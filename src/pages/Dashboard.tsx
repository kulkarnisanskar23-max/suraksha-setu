import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Shield, LogOut, Upload, File, Trash2, Share2, Download,
  Clock, CheckCircle, XCircle, RefreshCw, Lock, AlertTriangle, ShieldCheck, Database, Activity, Link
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
  access_requests?: {
    id: string;
    status: string;
    requester_ip: string | null;
    created_at: string;
  }[];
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
        share_links (
          id, token, expires_at, max_downloads, download_count, is_active,
          access_requests ( id, status, requester_ip, created_at )
        )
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

    // Fetch security logs (non-blocking - table may not exist yet)
    try {
      const { data: logsData, error: logsError } = await supabase
        .from('security_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(10);

      if (!logsError && logsData) setSecurityLogs(logsData as unknown as SecurityLog[]);

      const { data: sumData, error: sumError } = await supabase
        .from('security_logs')
        .select('threat_count');

      if (!sumError && sumData) {
        const total = sumData.reduce((acc, curr) => acc + (curr.threat_count || 0), 0);
        setTotalThreats(total);
      }
    } catch {
      // security_logs table may not be migrated yet — ignore silently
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
    // Set link to active
    await supabase.from('share_links').update({ is_active: true }).eq('id', linkId);
    // Update all pending requests for this link to approved
    await supabase.from('access_requests').update({ status: 'approved' }).eq('share_link_id', linkId).eq('status', 'pending');
    await fetchFiles();
    toast.success('Access granted and link activated.');
  };

  const denyShareLink = async (linkId: string) => {
    await supabase.from('access_requests').update({ status: 'denied' }).eq('share_link_id', linkId).eq('status', 'pending');
    await fetchFiles();
    toast.error('Access request denied.');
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
    toast.info('Link copied! For E2EE files, ensure you use the full link with key fragment generated during upload.');
    setTimeout(() => setCopiedToken(''), 2000);
  };

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  const activeFilesCount = files.filter(
    (f) => f.share_links.some((l) => !isExpired(l) && !isPending(l))
  ).length;
  const totalDownloads = files.reduce((acc, f) => acc + f.share_links.reduce((a, l) => a + l.download_count, 0), 0);

  return (
    <div className="min-h-screen bg-background cyber-mesh-bg selection:bg-primary/30 text-foreground">
      {/* Dynamic Background Elements */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] rounded-full bg-primary/5 blur-[120px] animate-pulse" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] rounded-full bg-accent/5 blur-[120px] animate-pulse" style={{ animationDelay: '2s' }} />
      </div>

      <nav className="sticky top-0 z-50 glass-dark border-b border-white/5 px-8 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-4 group cursor-pointer" onClick={() => navigate('/')}>
            <div className="w-10 h-10 rounded-xl bg-primary flex items-center justify-center shadow-lg shadow-primary/20 group-hover:scale-110 transition-transform">
              <Shield className="w-5 h-5 text-primary-foreground" />
            </div>
            <div className="hidden sm:block">
              <h1 className="font-display font-bold text-xl text-foreground tracking-tight italic">Suraksha Setu</h1>
              <p className="text-[8px] text-muted-foreground font-black uppercase tracking-[0.2em] -mt-1">Command Dashboard</p>
            </div>
          </div>

          <div className="flex items-center gap-6">
             <div className="hidden md:flex items-center gap-2 px-4 py-2 rounded-2xl bg-secondary/50 border border-white/5">
                <div className="w-2 h-2 rounded-full bg-primary animate-pulse" />
                <span className="text-xs font-bold text-muted-foreground truncate max-w-[150px]">{user?.email}</span>
             </div>
             <div className="flex items-center gap-3">
               <ThemeToggle />
               <LocaleSelector />
               <button
                 onClick={handleSignOut}
                 className="p-2 rounded-xl bg-secondary hover:bg-secondary/80 text-muted-foreground hover:text-foreground transition-all border border-white/5"
                 title={t('signOut')}
               >
                 <LogOut className="w-5 h-5" />
               </button>
             </div>
          </div>
        </div>
      </nav>

      <main className="relative z-10 max-w-7xl mx-auto px-8 py-12">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-8 mb-16 animate-reveal-up">
          <div>
            <h2 className="font-display font-black text-4xl md:text-5xl text-foreground mb-4 tracking-tight italic luxury-text">
              OPERATIONAL <span className="text-primary">OVERVIEW.</span>
            </h2>
            <p className="text-muted-foreground font-medium max-w-xl">
              Manage your encrypted bridges, monitor security logs, and maintain defensive protocols for all secure transit routes.
            </p>
          </div>
          <div className="flex items-center gap-4">
            <button
              onClick={panicLockdown}
              className="px-6 py-3 rounded-2xl bg-destructive text-destructive-foreground font-black text-xs uppercase tracking-widest shadow-xl shadow-destructive/20 hover:scale-105 transition-all active:scale-95 flex items-center gap-2"
            >
              <Lock className="w-4 h-4" />
              Panic Lockdown
            </button>
            <button
              onClick={() => setShowUploader(!showUploader)}
              className="px-8 py-3 rounded-2xl bg-primary text-primary-foreground font-black text-xs uppercase tracking-widest shadow-xl shadow-primary/20 hover:scale-105 transition-all active:scale-95 flex items-center gap-2"
            >
              <Upload className="w-4 h-4" />
              New Secure Route
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 mb-12 animate-reveal-up" style={{ animationDelay: '0.1s' }}>
          {[
            { label: 'Active Bridges', value: activeFilesCount, icon: Link, color: 'text-primary' },
            { label: 'Total Transit', value: totalDownloads, icon: Activity, color: 'text-emerald-500' },
            { label: 'Intercepted Threats', value: totalThreats, icon: ShieldCheck, color: 'text-orange-500' },
            { label: 'Security Level', value: 'Quantum', icon: Lock, color: 'text-indigo-500' },
          ].map((stat, i) => (
            <div key={stat.label} className="p-8 rounded-[2.5rem] bg-card border border-border/50 hover:border-primary/30 transition-all group relative overflow-hidden">
               <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 rounded-full blur-3xl group-hover:bg-primary/10 transition-colors" />
               <div className={`w-12 h-12 rounded-2xl bg-secondary flex items-center justify-center mb-6 group-hover:scale-110 transition-transform ${stat.color}`}>
                 <stat.icon className="w-6 h-6" />
               </div>
               <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-1">{stat.label}</p>
               <h4 className="text-3xl font-display font-black text-foreground">{stat.value}</h4>
            </div>
          ))}
        </div>

        {showUploader && (
          <div className="mb-12 animate-scale-in">
            <div className="glass-dark rounded-[3rem] p-8 border border-primary/20 shadow-2xl overflow-hidden relative">
               <div className="absolute top-0 left-0 w-full h-[2px] bg-primary/40 blur-sm animate-[scan_4s_linear_infinite]" />
               <div className="flex justify-between items-center mb-6">
                 <h3 className="font-display font-bold text-xl flex items-center gap-3 italic">
                   <div className="w-2 h-2 rounded-full bg-primary animate-pulse" />
                   Initialize Encryption Bridge
                 </h3>
                 <button onClick={() => setShowUploader(false)} className="p-2 rounded-xl hover:bg-white/5 transition-colors">
                   <XCircle className="w-5 h-5 text-muted-foreground" />
                 </button>
               </div>
               <FileUploader onUploadComplete={() => { fetchFiles(); }} />
            </div>
          </div>
        )}

        <div className="grid lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-6">
            <div className="flex items-center justify-between mb-4">
               <h3 className="font-display font-bold text-xl italic flex items-center gap-3">
                 <Database className="w-5 h-5 text-primary" />
                 Secure Storage Vault
               </h3>
               <button onClick={fetchFiles} className="text-[10px] font-black uppercase tracking-widest text-primary hover:text-primary/80 transition-colors flex items-center gap-2">
                 <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
                 Rescan Vault
               </button>
            </div>

            {loading ? (
              <div className="py-20 text-center animate-pulse">
                <Shield className="w-12 h-12 text-muted-foreground/20 mx-auto mb-4" />
                <p className="text-sm font-bold text-muted-foreground uppercase tracking-widest">Decrypting Vault Contents...</p>
              </div>
            ) : files.length === 0 ? (
              <div className="p-20 rounded-[3rem] border-2 border-dashed border-border/50 text-center">
                <Database className="w-12 h-12 text-muted-foreground/30 mx-auto mb-4" />
                <p className="text-muted-foreground font-medium mb-6">No secure routes established yet.</p>
                <button onClick={() => setShowUploader(true)} className="text-xs font-black uppercase tracking-widest text-primary hover:underline">Establish first route</button>
              </div>
            ) : (
              <div className="space-y-4">
                {files.map((file, i) => {
                  const pendingLink = file.share_links.find(isPending);
                  const activeLink = file.share_links.find((l) => !isExpired(l) && !isPending(l));
                  const hasExpiredLinks = file.share_links.some((l) => isExpired(l));
                  
                  return (
                    <div key={file.id} className="p-6 rounded-[2rem] bg-card border border-border/60 hover:border-primary/30 transition-all group animate-reveal-up" style={{ animationDelay: `${0.1 + i * 0.05}s` }}>
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                        <div className="flex items-center gap-6">
                          <div className="w-16 h-16 rounded-2xl bg-secondary flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform relative">
                            <File className="w-8 h-8 text-muted-foreground/50" />
                            {activeLink && <div className="absolute -top-1 -right-1 w-4 h-4 bg-emerald-500 rounded-full border-4 border-card" />}
                          </div>
                          <div className="min-w-0">
                            <h4 className="font-display font-bold text-lg text-foreground truncate max-w-[200px] mb-1 italic">{file.original_name}</h4>
                            <div className="flex items-center gap-3 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                              <span>{formatFileSize(file.file_size)}</span>
                              <div className="w-1 h-1 rounded-full bg-border" />
                              <span>{formatDate(file.created_at)}</span>
                            </div>
                            <div className="mt-2 flex flex-wrap gap-2">
                              {pendingLink && (
                                <span className="px-2 py-0.5 rounded-full bg-orange-500/10 border border-orange-500/20 text-orange-500 text-[8px] font-black uppercase tracking-widest">Awaiting Approval</span>
                              )}
                              {activeLink && (
                                <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 text-[8px] font-black uppercase tracking-widest">Tunnel Active</span>
                              )}
                              {hasExpiredLinks && !activeLink && (
                                <span className="px-2 py-0.5 rounded-full bg-destructive/10 border border-destructive/20 text-destructive text-[8px] font-black uppercase tracking-widest">Bridge Terminated</span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          {activeLink && (
                            <>
                              <button
                                onClick={() => copyShareLink(activeLink.token)}
                                className={`px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all flex items-center gap-2 ${
                                  copiedToken === activeLink.token 
                                  ? 'bg-emerald-500 text-emerald-foreground' 
                                  : 'bg-primary/10 text-primary border border-primary/20 hover:bg-primary/20'
                                }`}
                              >
                                {copiedToken === activeLink.token ? <CheckCircle className="w-3 h-3" /> : <Share2 className="w-3 h-3" />}
                                {copiedToken === activeLink.token ? 'Copied' : 'Share'}
                              </button>
                              <button
                                onClick={() => fetchDownloadLogs(activeLink.id)}
                                className="px-4 py-2 rounded-xl bg-secondary text-muted-foreground border border-white/5 hover:bg-secondary/80 text-[10px] font-black uppercase tracking-widest transition-all flex items-center gap-2"
                              >
                                <Activity className="w-3 h-3" />
                                Logs
                              </button>
                            </>
                          )}
                          <button
                            onClick={() => handleDelete(file.id, file.original_name)}
                            disabled={deletingId === file.id}
                            className="p-3 rounded-xl bg-destructive/5 text-destructive hover:bg-destructive/10 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {pendingLink && (
                        <div className="mt-6 p-4 rounded-2xl bg-orange-500/5 border border-orange-500/10 flex items-center justify-between">
                           <div className="flex items-center gap-3">
                             <AlertTriangle className="w-4 h-4 text-orange-500" />
                             <span className="text-xs font-bold text-orange-500">
                               {pendingLink.access_requests && pendingLink.access_requests.some(r => r.status === 'pending')
                                 ? `Access Requested from ${pendingLink.access_requests.filter(r => r.status === 'pending').length} recipient(s)`
                                 : 'Awaiting your approval to activate this link'}
                             </span>
                           </div>
                           <div className="flex gap-2">
                             <button
                               onClick={() => approveShareLink(pendingLink.id)}
                               className="px-3 py-1.5 rounded-lg bg-emerald-500 text-white text-[10px] font-black uppercase tracking-wider hover:bg-emerald-600 transition-colors flex items-center gap-1"
                             >
                               <CheckCircle className="w-3 h-3" />
                               Approve
                             </button>
                             <button
                               onClick={() => copyShareLink(pendingLink.token)}
                               className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-colors flex items-center gap-1 ${
                                 copiedToken === pendingLink.token
                                   ? 'bg-emerald-500 text-white'
                                   : 'bg-primary/10 text-primary border border-primary/20 hover:bg-primary/20'
                               }`}
                             >
                               {copiedToken === pendingLink.token ? <CheckCircle className="w-3 h-3" /> : <Share2 className="w-3 h-3" />}
                               {copiedToken === pendingLink.token ? 'Copied' : 'Share'}
                             </button>
                             <button
                               onClick={() => denyShareLink(pendingLink.id)}
                               className="px-3 py-1.5 rounded-lg bg-secondary text-muted-foreground border border-white/5 text-[10px] font-black uppercase tracking-wider hover:bg-secondary/80 transition-colors"
                             >
                               Deny
                             </button>
                           </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="space-y-8">
            <div>
               <h3 className="font-display font-bold text-xl italic flex items-center gap-3 mb-6">
                 <Shield className="w-5 h-5 text-orange-500" />
                 Defense Logs
               </h3>
               {securityLogs.length === 0 ? (
                 <div className="p-8 rounded-[2rem] bg-secondary/30 border border-white/5 text-center">
                    <ShieldCheck className="w-8 h-8 text-emerald-500 mx-auto mb-3 opacity-30" />
                    <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Perimeter Secure</p>
                 </div>
               ) : (
                 <div className="space-y-3">
                   {securityLogs.map((log) => (
                     <div key={log.id} className="p-4 rounded-2xl bg-card border border-border/50 hover:border-destructive/30 transition-all group">
                        <div className="flex items-center justify-between mb-2">
                           <span className="text-[10px] font-black text-destructive uppercase tracking-widest">{log.threat_count} THREATS BLOCKED</span>
                           <span className="text-[8px] text-muted-foreground">{formatDate(log.created_at)}</span>
                        </div>
                        <h5 className="text-xs font-bold text-foreground truncate mb-2">{log.file_name}</h5>
                        <div className="flex flex-wrap gap-1">
                          {log.threat_details.slice(0, 3).map((d, i) => (
                            <span key={i} className="text-[8px] px-1.5 py-0.5 rounded-full bg-destructive/10 text-destructive font-black uppercase tracking-tighter">{d}</span>
                          ))}
                        </div>
                     </div>
                   ))}
                 </div>
               )}
            </div>

            <div className="p-8 rounded-[3rem] bg-primary/10 border border-primary/20 relative overflow-hidden group">
               <div className="absolute top-0 right-0 w-24 h-24 bg-primary/20 rounded-full blur-2xl group-hover:scale-150 transition-transform duration-1000" />
               <ShieldCheck className="w-10 h-10 text-primary mb-6" />
               <h4 className="font-display font-bold text-lg mb-2 italic">Pro-Grade Defense</h4>
               <p className="text-xs text-muted-foreground leading-relaxed font-medium">
                 Your data is protected by AES-256 GCM encryption and automated malware signature scanning. Every link is a one-way bridge.
               </p>
            </div>
          </div>
        </div>
      </main>

      {logLinkId && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-8">
          <div className="absolute inset-0 bg-background/80 backdrop-blur-xl" onClick={closeLogs} />
          <div className="relative w-full max-w-lg glass-dark rounded-[3rem] p-10 border border-white/10 shadow-2xl animate-scale-in">
            <div className="flex items-center justify-between mb-8">
              <div>
                <h3 className="font-display font-black text-2xl italic luxury-text">TRANSIT LOGS.</h3>
                <p className="text-xs text-muted-foreground uppercase font-black tracking-widest mt-1">Audit Trail for Secure Bridge</p>
              </div>
              <button onClick={closeLogs} className="p-3 rounded-2xl bg-secondary hover:bg-secondary/80 transition-all border border-white/5">
                <XCircle className="w-6 h-6 text-muted-foreground" />
              </button>
            </div>

            <div className="max-h-[40vh] overflow-y-auto space-y-3 pr-2 scrollbar-premium">
              {loadingLogs ? (
                 <div className="py-12 text-center animate-pulse text-xs font-black uppercase tracking-widest text-muted-foreground">Synchronizing Records...</div>
              ) : downloadLogs.length === 0 ? (
                <div className="py-12 text-center text-xs font-black uppercase tracking-widest text-muted-foreground opacity-50">No Transit Data Available</div>
              ) : (
                downloadLogs.map((log, i) => (
                  <div key={i} className="flex items-center justify-between p-4 rounded-2xl bg-white/5 border border-white/5">
                    <div className="flex items-center gap-3">
                      <div className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      <span className="text-xs font-bold text-foreground">{new Date(log.downloaded_at).toLocaleString()}</span>
                    </div>
                    <span className="text-[10px] font-mono font-bold text-muted-foreground bg-secondary/50 px-2 py-1 rounded-lg">
                      {log.ip_address ?? 'DETACHED_IP'}
                    </span>
                  </div>
                ))
              )}
            </div>
            
            <button
               onClick={closeLogs}
               className="w-full mt-8 py-4 rounded-2xl bg-secondary hover:bg-secondary/80 text-foreground font-black text-xs uppercase tracking-widest transition-all"
            >
              Close Ledger
            </button>
          </div>
        </div>
      )}

      <div className="flex items-center gap-2 text-xs text-muted-foreground font-mono-cyber justify-center py-8">
        <Shield className="w-3.5 h-3.5 text-primary" />
        All transmissions are E2EE and monitored for integrity
      </div>
    </div>
  );
}
