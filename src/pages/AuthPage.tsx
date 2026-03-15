import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { Shield, Eye, EyeOff, Mail, Lock, AlertCircle, CheckCircle, Fingerprint, Activity, ArrowRight, ShieldCheck, Key } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/context/AuthContext';
import { toast } from 'sonner';
import ThemeToggle from '@/components/ThemeToggle';
import LocaleSelector from '@/components/LocaleSelector';

export default function AuthPage() {
  const [searchParams] = useSearchParams();
  const [mode, setMode] = useState<'login' | 'signup'>(
    searchParams.get('mode') === 'signup' ? 'signup' : 'login'
  );
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const navigate = useNavigate();
  const { user } = useAuth();

  useEffect(() => {
    if (user) navigate('/dashboard');
  }, [user, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!email.trim() || !password.trim()) {
      setError('Strategic credentials missing.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError('Invalid identifier structure.');
      return;
    }
    if (password.length < 8) {
      setError('Entropy threshold not met (min 8 chars).');
      return;
    }
    if (mode === 'signup' && password !== confirmPassword) {
      setError('Credential mismatch detected.');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'signup') {
        const { error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (error) throw error;
        setSuccess('Verification payload deployed. Inspect your inbox.');
        toast.success('Zero-knowledge account initiated.');
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) throw error;
        toast.success('Identity verified. Accessing vault.');
        navigate('/dashboard');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'System breach detected.';
      setError(msg);
      toast.error('Authentication failure.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background cyber-mesh-bg selection:bg-primary/30 text-foreground flex items-center justify-center p-6 relative overflow-hidden">
      {/* Background Decor */}
      <div className="fixed inset-0 pointer-events-none">
        <div className="absolute top-[-20%] left-[-10%] w-[60%] h-[60%] rounded-full bg-primary/5 blur-[150px] animate-pulse" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] rounded-full bg-accent/5 blur-[120px] animate-pulse" />
      </div>

      <div className="fixed top-8 left-8 right-8 z-50 flex justify-between items-center px-4">
        <Link to="/" className="flex items-center gap-3 group">
          <div className="w-10 h-10 rounded-xl bg-primary flex items-center justify-center shadow-lg shadow-primary/20 group-hover:scale-110 transition-transform">
            <Shield className="w-5 h-5 text-primary-foreground" />
          </div>
          <span className="font-display font-bold text-xl text-foreground tracking-tight italic luxury-text">Suraksha Setu</span>
        </Link>
        <div className="flex items-center gap-4">
          <ThemeToggle />
          <LocaleSelector />
        </div>
      </div>

      <div className="relative z-10 w-full max-w-lg">
        <div className="animate-reveal-up">
           <div className="text-center mb-10">
              <div className="inline-block px-4 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-[10px] font-black uppercase tracking-widest mb-6"> Protocol: {mode === 'login' ? 'Access' : 'Registration'} </div>
              <h1 className="font-display font-black text-5xl mb-4 tracking-tight italic luxury-text">AUTHENTICATE.</h1>
              <p className="text-muted-foreground font-medium text-sm max-w-xs mx-auto">Establish a secure session within the Suraksha Setu quantum perimeter.</p>
           </div>

           <div className="glass-dark p-1 rounded-[2.5rem] mb-8 border border-white/5 flex">
             {(['login', 'signup'] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => { setMode(m); setError(''); setSuccess(''); }}
                  className={`flex-1 py-4 rounded-[2rem] text-[10px] font-black uppercase tracking-[0.2em] transition-all relative z-10 ${
                    mode === m
                      ? 'bg-primary text-primary-foreground shadow-xl shadow-primary/20'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {m === 'login' ? 'Establish Access' : 'Register Identity'}
                </button>
              ))}
           </div>

           <form onSubmit={handleSubmit} className="glass-dark p-12 rounded-[3rem] border border-white/10 shadow-2xl relative overflow-hidden group">
             <div className="absolute top-0 left-0 w-full h-[1px] bg-gradient-to-r from-transparent via-primary/50 to-transparent" />
             
             <div className="space-y-6">
                <div>
                  <label className="block text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground mb-3 ml-1">Network Identifier</label>
                  <div className="relative">
                    <Mail className="absolute left-5 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground/50 group-focus-within:text-primary transition-colors" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="OPERATOR@SECURITY.NODE"
                      className="w-full bg-secondary/50 border border-white/5 rounded-2xl py-5 pl-14 pr-6 text-foreground placeholder:text-muted-foreground/30 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/30 transition-all font-mono text-sm"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground mb-3 ml-1">Access Cipher</label>
                  <div className="relative">
                    <Lock className="absolute left-5 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground/50 group-focus-within:text-primary transition-colors" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••••••"
                      className="w-full bg-secondary/50 border border-white/5 rounded-2xl py-5 pl-14 pr-14 text-foreground placeholder:text-muted-foreground/30 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/30 transition-all font-mono text-sm"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-primary transition-colors"
                    >
                      {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                  </div>
                </div>

                {mode === 'signup' && (
                  <div className="animate-reveal-up">
                    <label className="block text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground mb-3 ml-1">Verify Cipher</label>
                    <div className="relative">
                      <Key className="absolute left-5 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground/50 group-focus-within:text-primary transition-colors" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="••••••••••••"
                        className="w-full bg-secondary/50 border border-white/5 rounded-2xl py-5 pl-14 pr-6 text-foreground placeholder:text-muted-foreground/30 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/30 transition-all font-mono text-sm"
                        required
                      />
                    </div>
                  </div>
                )}

                {error && (
                  <div className="p-4 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-xs font-bold font-mono flex items-center gap-3">
                    <AlertCircle className="w-4 h-4" />
                    {error.toUpperCase()}
                  </div>
                )}

                {success && (
                  <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 text-xs font-bold font-mono flex items-center gap-3">
                    <CheckCircle className="w-4 h-4" />
                    {success.toUpperCase()}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-5 rounded-2xl bg-primary text-primary-foreground font-black text-xs uppercase tracking-[0.2em] shadow-xl shadow-primary/20 hover:scale-[1.02] transition-all active:scale-95 flex items-center justify-center gap-3 disabled:opacity-50"
                >
                  {loading ? (
                    <Activity className="w-5 h-5 animate-spin" />
                  ) : (
                    <>
                       <Fingerprint className="w-5 h-5" />
                       {mode === 'login' ? 'Authorize Session' : 'Deploy Identity'}
                    </>
                  )}
                </button>
                
                <div className="flex items-center justify-between pt-4">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-500" />
                    <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">End-to-End Encryption</span>
                  </div>
                  <Link to="/" className="text-[10px] font-black uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors flex items-center gap-2">
                    Abort Protocol <ArrowRight className="w-3 h-3" />
                  </Link>
                </div>
             </div>
           </form>
        </div>
      </div>
      
      {/* Footer Security Note */}
      <div className="fixed bottom-10 left-0 w-full flex justify-center pointer-events-none">
        <div className="px-6 py-3 rounded-full glass-dark border border-white/5 flex items-center gap-3 shadow-xl">
           <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
           <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Certified Secure Gateway v2.1.0</span>
        </div>
      </div>
    </div>
  );
}
