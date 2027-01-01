import React, { useState, useRef } from 'react';
import {
  Upload,
  FileText,
  Image as ImageIcon,
  File,
  Trash2,
  Download,
  Sparkles,
  Search,
  FolderOpen,
  CheckSquare,
  Square,
  Eye,
  X,
  Plus,
  Loader2,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { useFlowerTheme } from '../context/ThemeContext';
import { schoolworksApi, SchoolworkItem } from '../services/api';

interface SchoolworksViewProps {
  schoolworks: SchoolworkItem[];
  isLoading: boolean;
  onRefresh: () => Promise<void>;
  onGenerateStudyGuide: (selectedIds: string[], subjectHint?: string) => void;
}

const CATEGORIES = [
  'Lecture Notes',
  'Assignment',
  'Lab Report',
  'Handout',
  'Syllabus',
  'Reviewer',
  'Other',
];

function formatBytes(bytes: number): string {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => resolve('');
    reader.readAsText(file);
  });
}

export const SchoolworksView: React.FC<SchoolworksViewProps> = ({
  schoolworks,
  isLoading,
  onRefresh,
  onGenerateStudyGuide,
}) => {
  const { theme } = useFlowerTheme();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [uploadMode, setUploadMode] = useState<'file' | 'paste'>('file');
  const [isDragging, setIsDragging] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState('Lecture Notes');
  const [pastedText, setPastedText] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Library state
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState('All');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [previewItem, setPreviewItem] = useState<SchoolworkItem | null>(null);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleFilePicked = (file: File | undefined) => {
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      setError('File is too large. Please upload files up to 8 MB.');
      return;
    }
    setError('');
    setSelectedFile(file);
    if (!title.trim()) {
      setTitle(file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' '));
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    handleFilePicked(file);
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    const cleanTitle = title.trim();
    const cleanSubject = subject.trim() || 'General';

    if (!cleanTitle) {
      setError('Please enter a title for your schoolwork.');
      return;
    }

    if (uploadMode === 'file' && !selectedFile) {
      setError('Please choose a file to upload, or switch to Paste Notes.');
      return;
    }

    if (uploadMode === 'paste' && !pastedText.trim()) {
      setError('Please paste or type your notes/schoolwork content.');
      return;
    }

    setIsUploading(true);
    try {
      if (uploadMode === 'file' && selectedFile) {
        const isTextLike =
          selectedFile.type.startsWith('text/') ||
          /\.(txt|md|markdown|csv|json|xml|html|js|ts|py|java|c|cpp)$/i.test(selectedFile.name);

        const [extractedText, fileDataBase64] = await Promise.all([
          isTextLike ? readFileAsText(selectedFile) : Promise.resolve(''),
          readFileAsBase64(selectedFile),
        ]);

        await schoolworksApi.upload({
          title: cleanTitle,
          subject: cleanSubject,
          category,
          fileName: selectedFile.name,
          mimeType: selectedFile.type || 'application/octet-stream',
          fileSize: selectedFile.size,
          extractedText: extractedText.slice(0, 120_000),
          fileDataBase64,
        });
      } else {
        const text = pastedText.trim();
        await schoolworksApi.upload({
          title: cleanTitle,
          subject: cleanSubject,
          category,
          fileName: `${cleanTitle.replace(/[^\w\- ]+/g, '').replace(/\s+/g, '_') || 'notes'}.txt`,
          mimeType: 'text/plain',
          fileSize: new Blob([text]).size,
          extractedText: text.slice(0, 120_000),
          fileDataBase64: null,
        });
      }

      setTitle('');
      setSubject('');
      setSelectedFile(null);
      setPastedText('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      setSuccessMsg('Schoolwork uploaded and saved to your Neon library!');
      await onRefresh();
    } catch (err: any) {
      setError(err?.message || 'Upload failed. Please try again.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleOpenPreview = async (item: SchoolworkItem) => {
    setIsLoadingPreview(true);
    setPreviewItem(item);
    try {
      const res = await schoolworksApi.get(item.id);
      setPreviewItem(res.schoolwork);
    } catch {
      // keep metadata preview
    } finally {
      setIsLoadingPreview(false);
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await schoolworksApi.remove(id);
      setSelectedIds((prev) => prev.filter((x) => x !== id));
      if (previewItem?.id === id) setPreviewItem(null);
      await onRefresh();
    } catch (err: any) {
      setError(err?.message || 'Could not delete schoolwork.');
    } finally {
      setDeletingId(null);
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const filteredSchoolworks = schoolworks.filter((item) => {
    if (filterCategory !== 'All' && item.category !== filterCategory) return false;
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    return (
      item.title.toLowerCase().includes(q) ||
      item.subject.toLowerCase().includes(q) ||
      item.fileName.toLowerCase().includes(q) ||
      item.notesPreview.toLowerCase().includes(q)
    );
  });

  const renderFileIcon = (mimeType: string) => {
    if (mimeType.startsWith('image/')) return <ImageIcon className="w-4 h-4" />;
    if (mimeType === 'application/pdf' || mimeType.startsWith('text/')) return <FileText className="w-4 h-4" />;
    return <File className="w-4 h-4" />;
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Page Heading */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold tracking-tight">
            Schoolworks Vault
          </h1>
          <p className="text-xs sm:text-sm mt-1" style={{ color: theme.fontMuted }}>
            Upload lecture notes, PDFs, lab reports, or assignments — stored securely in Neon Postgres and ready for AI study guides.
          </p>
        </div>

        {selectedIds.length > 0 && (
          <button
            type="button"
            onClick={() => {
              const first = schoolworks.find((s) => s.id === selectedIds[0]);
              onGenerateStudyGuide(selectedIds, first?.subject);
            }}
            className="px-4 py-2.5 rounded-xl text-xs font-semibold text-white shadow-xs hover:opacity-95 transition-all flex items-center gap-2 cursor-pointer shrink-0"
            style={{ backgroundColor: theme.primary }}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Generate Study Guide ({selectedIds.length} selected)</span>
          </button>
        )}
      </div>

      {/* Upload Card */}
      <section
        className="rounded-3xl p-5 sm:p-6 border shadow-2xs space-y-5"
        style={{ backgroundColor: theme.bgCard, borderColor: theme.borderSubtle }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className="w-8 h-8 rounded-xl flex items-center justify-center text-white"
              style={{ backgroundColor: theme.primary }}
            >
              <Upload className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-serif text-base font-bold">Upload Schoolwork</h2>
              <p className="text-[11px]" style={{ color: theme.fontMuted }}>
                Supports PDF, images, Markdown, TXT, CSV, and pasted lecture notes (up to 8 MB)
              </p>
            </div>
          </div>

          {/* Toggle Upload Mode */}
          <div
            className="inline-flex p-1 rounded-xl border"
            style={{ backgroundColor: theme.bgPage, borderColor: theme.borderSubtle }}
          >
            <button
              type="button"
              onClick={() => setUploadMode('file')}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer"
              style={{
                backgroundColor: uploadMode === 'file' ? theme.bgCard : 'transparent',
                color: uploadMode === 'file' ? theme.primary : theme.fontMuted,
              }}
            >
              Upload File
            </button>
            <button
              type="button"
              onClick={() => setUploadMode('paste')}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer"
              style={{
                backgroundColor: uploadMode === 'paste' ? theme.bgCard : 'transparent',
                color: uploadMode === 'paste' ? theme.primary : theme.fontMuted,
              }}
            >
              Paste Notes
            </button>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl px-3.5 py-2.5 text-xs font-medium flex items-center gap-2 border bg-rose-500/10 border-rose-500/30 text-rose-600"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div
            role="status"
            className="rounded-xl px-3.5 py-2.5 text-xs font-medium flex items-center gap-2 border bg-emerald-500/10 border-emerald-500/30 text-emerald-700"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        <form onSubmit={handleUploadSubmit} className="space-y-4">
          {/* Metadata Row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label htmlFor="sw-title" className="block text-[11px] font-semibold" style={{ color: theme.fontMuted }}>
                Title *
              </label>
              <input
                id="sw-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Week 4 Microbiology Lab"
                className="w-full rounded-xl px-3.5 py-2 text-xs border outline-none"
                style={{
                  backgroundColor: theme.bgPage,
                  borderColor: theme.borderSubtle,
                  color: theme.fontPrimary,
                }}
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="sw-subject" className="block text-[11px] font-semibold" style={{ color: theme.fontMuted }}>
                Subject / Course
              </label>
              <input
                id="sw-subject"
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g. Organic Chemistry"
                className="w-full rounded-xl px-3.5 py-2 text-xs border outline-none"
                style={{
                  backgroundColor: theme.bgPage,
                  borderColor: theme.borderSubtle,
                  color: theme.fontPrimary,
                }}
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="sw-category" className="block text-[11px] font-semibold" style={{ color: theme.fontMuted }}>
                Category
              </label>
              <select
                id="sw-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl px-3 py-2 text-xs border outline-none cursor-pointer"
                style={{
                  backgroundColor: theme.bgPage,
                  borderColor: theme.borderSubtle,
                  color: theme.fontPrimary,
                }}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {uploadMode === 'file' ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className="rounded-2xl border-2 border-dashed p-6 text-center cursor-pointer transition-all"
              style={{
                borderColor: isDragging || selectedFile ? theme.primary : theme.borderSubtle,
                backgroundColor: isDragging ? theme.primaryLight : theme.bgPage,
              }}
            >
              <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                accept=".pdf,.txt,.md,.csv,.json,.doc,.docx,.png,.jpg,.jpeg,.webp"
                onChange={(e) => handleFilePicked(e.target.files?.[0])}
              />
              {selectedFile ? (
                <div className="flex flex-col items-center gap-1.5">
                  <div
                    className="w-10 h-10 rounded-2xl flex items-center justify-center"
                    style={{ backgroundColor: theme.primaryLight, color: theme.primary }}
                  >
                    {renderFileIcon(selectedFile.type)}
                  </div>
                  <p className="text-xs font-bold">{selectedFile.name}</p>
                  <p className="text-[11px]" style={{ color: theme.fontMuted }}>
                    {formatBytes(selectedFile.size)} · Click to choose a different file
                  </p>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-1.5">
                  <Upload className="w-6 h-6" style={{ color: theme.primary }} />
                  <p className="text-xs font-semibold">
                    Drop your schoolwork file here, or <span style={{ color: theme.primary }}>browse</span>
                  </p>
                  <p className="text-[11px]" style={{ color: theme.fontMuted }}>
                    PDF, Images (PNG/JPG), TXT, Markdown, CSV, DOCX — up to 8 MB
                  </p>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-1">
              <label htmlFor="sw-paste" className="block text-[11px] font-semibold" style={{ color: theme.fontMuted }}>
                Notes or Assignment Content *
              </label>
              <textarea
                id="sw-paste"
                rows={5}
                value={pastedText}
                onChange={(e) => setPastedText(e.target.value)}
                placeholder="Paste your lecture notes, reading excerpts, lab observations, or reviewer text here..."
                className="w-full rounded-2xl p-3.5 text-xs leading-relaxed border outline-none resize-y"
                style={{
                  backgroundColor: theme.bgPage,
                  borderColor: theme.borderSubtle,
                  color: theme.fontPrimary,
                }}
              />
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isUploading}
              className="w-full sm:w-auto px-5 py-3 sm:py-2.5 rounded-xl text-xs font-semibold text-white shadow-xs hover:opacity-95 active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 min-h-[44px]"
              style={{ backgroundColor: theme.primary }}
            >
              {isUploading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Uploading to Neon...</span>
                </>
              ) : (
                <>
                  <Plus className="w-3.5 h-3.5" />
                  <span>Save Schoolwork</span>
                </>
              )}
            </button>
          </div>
        </form>
      </section>

      {/* Library Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1">
          {['All', ...CATEGORIES].map((cat) => {
            const active = filterCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setFilterCategory(cat)}
                className="px-3 py-1.5 rounded-full text-[11px] font-semibold border whitespace-nowrap transition-all cursor-pointer"
                style={{
                  backgroundColor: active ? theme.primary : theme.bgCard,
                  borderColor: active ? theme.primary : theme.borderSubtle,
                  color: active ? '#FFFFFF' : theme.fontBody,
                }}
              >
                {cat}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-60 shrink-0">
          <Search className="w-3.5 h-3.5 opacity-45 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search schoolworks..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-xl pl-8 pr-3 py-1.5 text-xs border outline-none"
            style={{
              backgroundColor: theme.bgCard,
              borderColor: theme.borderSubtle,
              color: theme.fontPrimary,
            }}
          />
        </div>
      </div>

      {/* Schoolworks List */}
      {isLoading ? (
        <div
          className="rounded-3xl p-10 border text-center flex flex-col items-center gap-2"
          style={{ backgroundColor: theme.bgCard, borderColor: theme.borderSubtle }}
        >
          <Loader2 className="w-5 h-5 animate-spin" style={{ color: theme.primary }} />
          <p className="text-xs" style={{ color: theme.fontMuted }}>
            Loading your schoolworks from Neon...
          </p>
        </div>
      ) : filteredSchoolworks.length === 0 ? (
        <div
          className="rounded-3xl p-10 border text-center space-y-2"
          style={{ backgroundColor: theme.bgCard, borderColor: theme.borderSubtle }}
        >
          <FolderOpen className="w-8 h-8 mx-auto opacity-40" style={{ color: theme.primary }} />
          <h3 className="font-serif text-base font-bold">No schoolworks yet</h3>
          <p className="text-xs max-w-md mx-auto" style={{ color: theme.fontMuted }}>
            Upload your first lecture PDF, worksheet, or pasted notes above to build your personal study vault.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredSchoolworks.map((item) => {
            const isSelected = selectedIds.includes(item.id);
            return (
              <div
                key={item.id}
                className="rounded-2xl p-4 sm:p-5 border transition-all flex flex-col justify-between gap-3"
                style={{
                  backgroundColor: theme.bgCard,
                  borderColor: isSelected ? theme.primary : theme.borderSubtle,
                  boxShadow: isSelected ? `0 0 0 1px ${theme.primary}` : undefined,
                }}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => toggleSelect(item.id)}
                      className="flex items-start gap-2.5 text-left cursor-pointer group min-w-0 flex-1"
                    >
                      <span className="mt-0.5 shrink-0" style={{ color: isSelected ? theme.primary : theme.fontMuted }}>
                        {isSelected ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4" />}
                      </span>
                      <div className="min-w-0">
                        <h3 className="font-serif text-base font-bold leading-snug break-words group-hover:underline">
                          {item.title}
                        </h3>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          <span
                            className="text-[10px] font-semibold px-2 py-0.5 rounded-full"
                            style={{ backgroundColor: theme.primaryLight, color: theme.primary }}
                          >
                            {item.subject}
                          </span>
                          <span
                            className="text-[10px] font-medium px-2 py-0.5 rounded-full border"
                            style={{ borderColor: theme.borderSubtle, color: theme.fontMuted }}
                          >
                            {item.category}
                          </span>
                        </div>
                      </div>
                    </button>

                    <div
                      className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                      style={{ backgroundColor: theme.bgPage, color: theme.primary }}
                    >
                      {renderFileIcon(item.mimeType)}
                    </div>
                  </div>

                  <p className="text-xs leading-relaxed line-clamp-2" style={{ color: theme.fontMuted }}>
                    {item.notesPreview}
                  </p>

                  <div className="flex items-center gap-3 text-[11px]" style={{ color: theme.fontMuted }}>
                    <span className="truncate max-w-[180px]" title={item.fileName}>
                      {item.fileName}
                    </span>
                    <span>·</span>
                    <span>{formatBytes(item.fileSize)}</span>
                    <span>·</span>
                    <span>{new Date(item.createdAt).toLocaleDateString()}</span>
                  </div>
                </div>

                {/* Actions */}
                <div
                  className="pt-3 border-t flex flex-wrap items-center justify-between gap-2"
                  style={{ borderColor: theme.borderSubtle }}
                >
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleOpenPreview(item)}
                      className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border hover:opacity-85 transition-opacity flex items-center gap-1 cursor-pointer"
                      style={{ borderColor: theme.borderSubtle, color: theme.fontBody }}
                    >
                      <Eye className="w-3 h-3" />
                      <span>Preview</span>
                    </button>

                    <a
                      href={schoolworksApi.downloadUrl(item.id)}
                      download={item.fileName}
                      className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border hover:opacity-85 transition-opacity flex items-center gap-1"
                      style={{ borderColor: theme.borderSubtle, color: theme.fontBody }}
                    >
                      <Download className="w-3 h-3" />
                      <span>Download</span>
                    </a>

                    <button
                      type="button"
                      disabled={deletingId === item.id}
                      onClick={() => handleDelete(item.id)}
                      className="p-1.5 rounded-lg border hover:opacity-85 transition-opacity cursor-pointer text-rose-500 disabled:opacity-40"
                      style={{ borderColor: theme.borderSubtle }}
                      title="Delete schoolwork"
                      aria-label="Delete schoolwork"
                    >
                      {deletingId === item.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => onGenerateStudyGuide([item.id], item.subject)}
                    className="px-3 py-1.5 rounded-lg text-[11px] font-semibold text-white hover:opacity-95 transition-opacity flex items-center gap-1.5 cursor-pointer"
                    style={{ backgroundColor: theme.primary }}
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>AI Study Guide</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Preview Modal (Bottom Sheet on Phone, Centered Modal on Desktop) */}
      {previewItem && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4 animate-in fade-in duration-150"
          onClick={() => setPreviewItem(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[88vh] sm:max-h-[82vh] rounded-t-3xl sm:rounded-3xl border shadow-2xl flex flex-col overflow-hidden pb-safe"
            style={{ backgroundColor: theme.bgCard, borderColor: theme.borderSubtle }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="px-5 py-4 border-b flex items-center justify-between gap-3"
              style={{ borderColor: theme.borderSubtle }}
            >
              <div className="min-w-0">
                <h3 className="font-serif text-lg font-bold truncate">{previewItem.title}</h3>
                <p className="text-[11px]" style={{ color: theme.fontMuted }}>
                  {previewItem.subject} · {previewItem.category} · {previewItem.fileName} ({formatBytes(previewItem.fileSize)})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="p-1.5 rounded-xl hover:opacity-75 cursor-pointer"
                style={{ color: theme.fontMuted }}
                aria-label="Close preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex-1">
              {isLoadingPreview ? (
                <div className="py-10 flex items-center justify-center gap-2 text-xs" style={{ color: theme.fontMuted }}>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Loading content...</span>
                </div>
              ) : previewItem.extractedText ? (
                <pre
                  className="whitespace-pre-wrap font-sans text-xs sm:text-sm leading-relaxed"
                  style={{ color: theme.fontBody }}
                >
                  {previewItem.extractedText}
                </pre>
              ) : (
                <div className="py-8 text-center space-y-2">
                  <p className="text-xs" style={{ color: theme.fontMuted }}>
                    Binary file stored safely in Neon ({previewItem.mimeType}). Use Download to open locally, or generate an AI Study Guide directly from it!
                  </p>
                </div>
              )}
            </div>

            <div
              className="px-5 py-3.5 border-t flex items-center justify-between gap-2"
              style={{ borderColor: theme.borderSubtle }}
            >
              <a
                href={schoolworksApi.downloadUrl(previewItem.id)}
                download={previewItem.fileName}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold border flex items-center gap-1.5"
                style={{ borderColor: theme.borderSubtle, color: theme.fontPrimary }}
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download File</span>
              </a>
              <button
                type="button"
                onClick={() => {
                  const id = previewItem.id;
                  const subj = previewItem.subject;
                  setPreviewItem(null);
                  onGenerateStudyGuide([id], subj);
                }}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
                style={{ backgroundColor: theme.primary }}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Generate AI Study Guide</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
