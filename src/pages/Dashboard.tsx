import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Shield, LogOut, Upload, File, Trash2, Share2, Download,
  Clock, CheckCircle, XCircle, RefreshCw, Lock
} from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/context/AuthContext';
import { useLocale } from '@/context/LocaleContext';
import FileUploader from '@/components/FileUploader';
import LocaleSelector from '@/components/LocaleSelector';
import ThemeToggle from '@/components/ThemeToggle';
import { getEditPermission, toggleEditPermission, getEditedFile } from '@/lib/localPermissions';

interface SecurityLog {
  id: string;
  file_name: string;
  threat_count: number;
  threat_details: string[];
  created_at: string;
}

interface FileRecord {
  id: string;
  original_name: string;
  file_size: number;
  file_type: string;
  created_at: string;
  share_links: ShareLink[];
}

interface ShareLink {
  id: string;
  token: string;
  expires_at: string | null;
  max_downloads: number | null;
  download_count: number;
  is_active: boolean;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit'
  });
}

function isPending(link: ShareLink): boolean {
  return !link.is_active;
}

function isExpired(link: ShareLink): boolean {
  if (link.expires_at && new Date(link.expires_at) < new Date()) return true;
  if (link.max_downloads !== null && link.download_count >= link.max_downloads) return true;
  return false;
}

export default function Dashboard() {
  const { user, signOut } = useAuth();
  const { t } = useLocale();
  const navigate = useNavigate();
  const [files, setFiles] = useState<FileRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [securityLogs, setSecurityLogs] = useState<SecurityLog[]>([]);
  const [totalThreats, setTotalThreats] = useState(0);
  const [showUploader, setShowUploader] = useState(false);
  const [copiedToken, setCopiedToken] = useState('');
  const [deletingId, setDeletingId] = useState('');
  const [logLinkId, setLogLinkId] = useState<string | null>(null);
  const [downloadLogs, setDownloadLogs] = useState<{ downloaded_at: string; ip_address: string | null; }[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [filePermissions, setFilePermissions] = useState<Record<string, boolean>>({});
  const [hasEditedVersion, setHasEditedVersion] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!user) navigate('/auth');
    else fetchFiles();
  }, [user]);

  const fetchFiles = async () => {
    setLoading(true);
    const { data: filesData, error: filesError } = await supabase
      .from('encrypted_files')
      .select(`
        id, original_name, file_size, file_type, created_at,
        share_links (id, token, expires_at, max_downloads, download_count, is_active)
      `)
      .order('created_at', { ascending: false });

    if (!filesError && filesData) {
      setFiles(filesData as FileRecord[]);
      
      const newPerms: Record<string, boolean> = {};
      const newEdited: Record<string, boolean> = {};
      filesData.forEach(f => {
        newPerms[f.id] = getEditPermission(f.id);
        const edited = getEditedFile(f.id);
        newEdited[f.id] = !!edited;
      });
      setFilePermissions(newPerms);
      setHasEditedVersion(newEdited);
    }

    // Fetch security logs
    const { data: logsData, error: logsError } = await supabase
      .from('security_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(10);

    if (!logsError && logsData) setSecurityLogs(logsData as unknown as SecurityLog[]);
    
    // Fetch total threat count (sum)
    const { data: sumData, error: sumError } = await supabase
      .from('security_logs')
      .select('threat_count');
    
    if (!sumError && sumData) {
      const total = sumData.reduce((acc, curr) => acc + (curr.threat_count || 0), 0);
      setTotalThreats(total);
    }
    
    setLoading(false);
  };

  const handleDelete = async (fileId: string, storagePath: string) => {
    setDeletingId(fileId);
    await supabase.storage.from('encrypted-files').remove([storagePath]);
    await supabase.from('encrypted_files').delete().eq('id', fileId);
    await fetchFiles();
    setDeletingId('');
  };

  const approveShareLink = async (linkId: string) => {
    await supabase.from('share_links').update({ is_active: true }).eq('id', linkId);
    await fetchFiles();
  };

  const revokeShareLink = async (linkId: string) => {
    await supabase.from('share_links').update({ is_active: false }).eq('id', linkId);
    await fetchFiles();
  };

  const handleToggleEdit = (fileId: string) => {
    const newValue = toggleEditPermission(fileId);
    setFilePermissions(prev => ({ ...prev, [fileId]: newValue }));
  };

  const downloadEditedVersion = (fileId: string, originalName: string) => {
    const edited = getEditedFile(fileId);
    if (!edited) return;

    fetch(edited.dataUrl)
      .then(res => res.blob())
      .then(blob => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `[Edited]_${edited.fileName || originalName}`;
        a.click();
        URL.revokeObjectURL(url);
      });
  };


  const panicLockdown = async () => {
    if (!user) return;
    const confirmed = window.confirm(
      'This will immediately revoke access to all shared links. Continue?'
    );
    if (!confirmed) return;

    try {
      const { error } = await supabase
        .from('share_links')
        .update({ is_active: false })
        .eq('user_id', user.id);

      if (error) throw error;
      
      await fetchFiles();
      toast.success('Panic Lockdown: All access revoked.');
    } catch (err) {
      console.error('Lockdown failed:', err);
      toast.error('Panic Lockdown failed. Please try again.');
    }
  };

  const fetchDownloadLogs = async (linkId: string) => {
    setLogLinkId(linkId);
    setLoadingLogs(true);
    const { data } = await supabase
      .from('download_logs')
      .select('downloaded_at, ip_address')
      .eq('share_link_id', linkId)
      .order('downloaded_at', { ascending: false })
      .limit(20);

    setDownloadLogs((data ?? []) as { downloaded_at: string; ip_address: string | null }[]);
    setLoadingLogs(false);
  };

  const closeLogs = () => {
    setLogLinkId(null);
    setDownloadLogs([]);
  };

  const copyShareLink = (token: string) => {
    navigator.clipboard.writeText(`${window.location.origin}/share/${token}`);
    setCopiedToken(token);
    setTimeout(() => setCopiedToken(''), 2000);
  };

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  const activeFiles = files.filter(
    (f) => f.share_links.some((l) => !isExpired(l) && !isPending(l)) || f.share_links.length === 0
  );
  const pendingFiles = files.filter((f) => f.share_links.some((l) => isPending(l)));
  const totalDownloads = files.reduce((acc, f) => acc + f.share_links.reduce((a, l) => a + l.download_count, 0), 0);

  return (
    <div className="min-h-screen relative bg-gradient-to-br from-indigo-950 via-slate-950 to-cyan-950 text-white overflow-hidden">
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute -top-20 -left-20 w-72 h-72 rounded-full bg-indigo-500/30 blur-3xl animate-pulse" />
        <div className="absolute bottom-0 right-0 w-96 h-96 rounded-full bg-cyan-500/20 blur-3xl animate-pulse" />
      </div>
      {/* Navbar */}
      <nav className="sticky top-0 z-40 border-b border-white/10 bg-black/30 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-primary/10 border border-primary/30 flex items-center justify-center glow">
              <Shield className="w-5 h-5 text-cyber" />
            </div>
            <div>
              <div className="font-display font-bold text-base text-gradient-cyber">SURKSHA SETU</div>
              <div className="text-xs font-mono-cyber text-muted-foreground">{t('dashboard')}</div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-secondary border border-border">
              <div className="status-dot-active" />
              <span className="text-xs font-mono-cyber text-muted-foreground truncate max-w-40">{user?.email}</span>
            </div>
            <button
              onClick={handleSignOut}
              className="flex items-center gap-2 px-3 py-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition-all text-sm"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">{t('signOut')}</span>
            </button>
          </div>
        </div>
      </nav>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          {[
            { label: t('totalFiles'), value: files.length, icon: File, color: 'text-cyber' },
            { label: t('activeLinks'), value: activeFiles.length, icon: Share2, color: 'text-cyber' },
            { label: 'Threats Blocked', value: totalThreats, icon: Shield, color: 'text-destructive' },
            { label: t('totalDownloads'), value: totalDownloads, icon: Download, color: 'text-accent-glow' },
            { label: t('encryption'), value: 'AES-256', icon: Lock, color: 'text-cyber' },
          ].map((stat) => (
            <div key={stat.label} className="p-4 rounded-2xl border border-white/20 bg-white/10 backdrop-blur-md shadow-sm">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-mono-cyber text-muted-foreground tracking-widest uppercase">{stat.label}</span>
                <stat.icon className={`w-4 h-4 ${stat.color}`} />
              </div>
              <div className={`font-display font-bold text-2xl ${stat.color}`}>{stat.value}</div>
            </div>
          ))}
        </div>

        {/* Emergency lock */}
        <div className="flex justify-end">
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <LocaleSelector />
            <button
              onClick={panicLockdown}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-destructive text-white font-semibold text-sm hover:bg-destructive/90 transition-colors"
            >
              <Lock className="w-4 h-4" />
              {t('panicLockdown')}
            </button>
          </div>
        </div>

        {/* Upload section */}
        <div className="rounded-xl border border-border bg-card overflow-hidden">
          <div
            className="flex items-center justify-between p-4 cursor-pointer hover:bg-secondary/50 transition-colors"
            onClick={() => setShowUploader(!showUploader)}
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center">
                <Upload className="w-4 h-4 text-cyber" />
              </div>
              <div>
                <h2 className="font-display font-semibold text-foreground">{t('uploadEncrypt')}</h2>
                <p className="text-xs text-muted-foreground">{t('uploadSubtitle')}</p>
              </div>
            </div>
            <div className={`w-6 h-6 rounded border border-primary/30 flex items-center justify-center text-cyber text-sm transition-transform ${showUploader ? 'rotate-45' : ''}`}>+</div>
          </div>
          {showUploader && (
            <div className="p-4 border-t border-border">
              <FileUploader onUploadComplete={() => { fetchFiles(); }} />
            </div>
          )}
        </div>

        {/* Security Logs Section */}
        {securityLogs.length > 0 && (
          <div className="rounded-xl border border-destructive/20 bg-destructive/5 overflow-hidden">
            <div className="flex items-center justify-between p-4 border-b border-destructive/10">
              <h2 className="font-display font-semibold text-destructive flex items-center gap-2 text-sm uppercase tracking-widest">
                <Shield className="w-4 h-4" />
                Security Threat Activity
              </h2>
            </div>
            <div className="divide-y divide-destructive/10">
              {securityLogs.map((log) => (
                <div key={log.id} className="p-4 flex items-center justify-between gap-4 bg-black/10">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-foreground text-sm truncate">{log.file_name}</span>
                      <span className="px-1.5 py-0.5 rounded bg-destructive/20 text-destructive text-[10px] font-bold uppercase">Blocked</span>
                    </div>
                    <div className="flex items-center gap-3 mt-1 text-[10px] text-muted-foreground font-mono-cyber">
                      <span>{formatDate(log.created_at)}</span>
                      <span className="text-destructive/80">{log.threat_count} threat vectors detected</span>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1 justify-end max-w-[200px]">
                    {log.threat_details.map((detail, i) => (
                      <span key={i} className="text-[9px] px-1.5 py-0.5 rounded-full bg-destructive/10 border border-destructive/20 text-destructive/70 whitespace-nowrap">
                        {detail}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Files list */}
        <div className="rounded-xl border border-border bg-card overflow-hidden">
          <div className="flex items-center justify-between p-4 border-b border-border">
            <h2 className="font-display font-semibold text-foreground flex items-center gap-2">
              <File className="w-4 h-4 text-cyber" />
              {t('yourEncryptedFiles')}
            </h2>
            <button
              onClick={fetchFiles}
              className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              {t('refresh')}
            </button>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-12">
              <div className="flex items-center gap-3 text-muted-foreground">
                <div className="w-5 h-5 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
                <span className="font-mono-cyber text-sm">{t('loadingFiles')}</span>
              </div>
            </div>
          ) : files.length === 0 ? (
            <div className="text-center py-12">
              <Shield className="w-12 h-12 text-muted-foreground/30 mx-auto mb-3" />
              <p className="text-muted-foreground font-display">{t('noFiles')}</p>
              <p className="text-xs text-muted-foreground/60 mt-1">{t('uploadFirst')}</p>
            </div>
          ) : (
            <div className="divide-y divide-border">
              {files.map((file) => {
                const pendingLink = file.share_links.find(isPending);
                const activeLink = file.share_links.find((l) => !isExpired(l) && !isPending(l));
                const hasExpiredLinks = file.share_links.some((l) => isExpired(l));

                return (
                  <div key={file.id} className="p-4 hover:bg-secondary/30 transition-colors">
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-lg bg-secondary border border-border flex items-center justify-center flex-shrink-0 mt-0.5">
                        <File className="w-5 h-5 text-muted-foreground" />
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-medium text-foreground text-sm truncate max-w-64">{file.original_name}</span>
                          <span className="text-xs text-muted-foreground">{formatFileSize(file.file_size)}</span>
                          {pendingLink ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 border border-amber-200 text-amber-700 text-xs font-mono-cyber">
                              <Clock className="w-3 h-3" /> {t('pendingApproval')}
                            </span>
                          ) : activeLink ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/10 border border-primary/20 text-cyber text-xs font-mono-cyber">
                              <div className="status-dot-active scale-75" /> {t('active')}
                            </span>
                          ) : hasExpiredLinks ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-destructive/10 border border-destructive/20 text-destructive text-xs font-mono-cyber">
                              <XCircle className="w-3 h-3" /> {t('expired')}
                            </span>
                          ) : null}
                        </div>

                        <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
                          <span className="flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {formatDate(file.created_at)}
                          </span>
                          {activeLink && (
                            <>
                              <span className="flex items-center gap-1">
                                <Download className="w-3 h-3" />
                                {activeLink.download_count} downloads
                                {activeLink.max_downloads && ` / ${activeLink.max_downloads} max`}
                              </span>
                              {activeLink.expires_at && (
                                <span className="flex items-center gap-1">
                                  <Clock className="w-3 h-3" />
                                  Expires {formatDate(activeLink.expires_at)}
                                </span>
                              )}
                            </>
                          )}
                          <span className="flex items-center gap-1 border-l border-border pl-3 ml-1">
                            {filePermissions[file.id] ? (
                              <span className="text-cyber flex items-center gap-1 cursor-pointer" onClick={() => handleToggleEdit(file.id)}>
                                <CheckCircle className="w-3 h-3" /> Allow Edit: ON
                              </span>
                            ) : (
                              <span className="text-muted-foreground flex items-center gap-1 cursor-pointer" onClick={() => handleToggleEdit(file.id)}>
                                <XCircle className="w-3 h-3" /> Allow Edit: OFF
                              </span>
                            )}
                          </span>
                          {hasEditedVersion[file.id] && (
                            <span 
                              className="flex items-center gap-1 border-l border-border pl-3 ml-1 text-accent-glow cursor-pointer hover:underline"
                              onClick={() => downloadEditedVersion(file.id, file.original_name)}
                            >
                              <File className="w-3 h-3" /> Edited Version Available
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="flex items-center gap-2 flex-shrink-0">
                        {pendingLink && (
                          <>
                            <button
                              onClick={() => approveShareLink(pendingLink.id)}
                              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-display font-semibold bg-primary/10 text-cyber border border-primary/20 hover:bg-primary/20 transition-all"
                            >
                              <CheckCircle className="w-3.5 h-3.5" />
                              {t('approve')}
                            </button>
                            <button
                              onClick={() => revokeShareLink(pendingLink.id)}
                              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-display font-semibold bg-destructive/10 text-destructive border border-destructive/20 hover:bg-destructive/20 transition-all"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              {t('revoke')}
                            </button>
                          </>
                        )}
                        {activeLink && (
                          <>
                            <button
                              onClick={() => copyShareLink(activeLink.token)}
                              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-display font-semibold transition-all ${
                                copiedToken === activeLink.token
                                  ? 'bg-primary/20 text-cyber border border-primary/30'
                                  : 'bg-primary/10 text-cyber border border-primary/20 hover:bg-primary/20'
                              }`}
                            >
                              {copiedToken === activeLink.token ? (
                                <CheckCircle className="w-3.5 h-3.5" />
                              ) : (
                                <Share2 className="w-3.5 h-3.5" />
                              )}
                              {copiedToken === activeLink.token ? t('copied') : t('share')}
                            </button>
                            <button
                              onClick={() => fetchDownloadLogs(activeLink.id)}
                              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-display font-semibold bg-secondary text-muted-foreground border border-border hover:bg-secondary/70 transition-all"
                            >
                              <Clock className="w-3.5 h-3.5" />
                              {t('logs')}
                            </button>
                            <button
                              onClick={() => revokeShareLink(activeLink.id)}
                              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-display font-semibold bg-destructive/10 text-destructive border border-destructive/20 hover:bg-destructive/20 transition-all"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              {t('revoke')}
                            </button>
                          </>
                        )}
                        <button
                          onClick={() => handleDelete(file.id, file.original_name)}
                          disabled={deletingId === file.id}
                          className="p-2 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-all"
                        >
                          {deletingId === file.id ? (
                            <div className="w-3.5 h-3.5 border-2 border-destructive/30 border-t-destructive rounded-full animate-spin" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Download logs modal */}
        {logLinkId && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
            <div className="w-full max-w-lg rounded-2xl bg-card border border-border p-6 shadow-xl">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 className="font-display font-semibold text-lg text-foreground">{t('logsTitle')}</h3>
                  <p className="text-xs text-muted-foreground">{t('logsSubtitle')}</p>
                </div>
                <button
                  onClick={closeLogs}
                  className="text-muted-foreground hover:text-foreground"
                >
                  {t('close')}
                </button>
              </div>

              <div className="mt-4">
                {loadingLogs ? (
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <div className="w-4 h-4 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
                    {t('loadingLogs')}
                  </div>
                ) : downloadLogs.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{t('logsNoData')}</p>
                ) : (
                  <div className="space-y-2">
                    {downloadLogs.map((log) => (
                      <div key={log.downloaded_at} className="flex items-center justify-between rounded-lg bg-secondary/30 px-4 py-2">
                        <span className="text-xs font-mono-cyber text-foreground">{new Date(log.downloaded_at).toLocaleString()}</span>
                        <span className="text-xs text-muted-foreground">
                          {log.ip_address ?? t('unknownIp')}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Security note */}
        <div className="flex items-center gap-2 text-xs text-muted-foreground font-mono-cyber justify-center py-2">
          <Shield className="w-3.5 h-3.5 text-cyber" />
          {t('securityNote') }
        </div>
      </div>
    </div>
  );
}
