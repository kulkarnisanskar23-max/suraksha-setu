import { Shield, Lock, Globe, Zap, ArrowRight, ShieldCheck, Fingerprint, Database } from 'lucide-react';
import { Link } from 'react-router-dom';

const features = [
  {
    icon: Fingerprint,
    title: 'Biometric Encryption',
    desc: 'Client-side AES-256 encryption ensures your data is only readable by authorized recipients.',
    color: 'text-primary'
  },
  {
    icon: ShieldCheck,
    title: 'Malware Shield',
    desc: 'Real-time scanning engine blocks malicious executables and suspicious payloads instantly.',
    color: 'text-emerald-500'
  },
  {
    icon: Database,
    title: 'Zero-Knowledge Storage',
    desc: 'We never see your files or passwords. Your security remains entirely under your control.',
    color: 'text-indigo-500'
  }
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-background cyber-mesh-bg selection:bg-primary/30">
      {/* Dynamic Background Elements */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] rounded-full bg-primary/5 blur-[120px] animate-pulse" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] rounded-full bg-accent/5 blur-[120px] animate-pulse" style={{ animationDelay: '2s' }} />
      </div>

      <nav className="relative z-50 flex items-center justify-between px-8 py-6 max-w-7xl mx-auto">
        <div className="flex items-center gap-4 group cursor-pointer">
          <div className="w-12 h-12 rounded-2xl bg-primary flex items-center justify-center shadow-2xl shadow-primary/20 group-hover:scale-110 transition-transform duration-500">
            <Shield className="w-6 h-6 text-primary-foreground" />
          </div>
          <div className="hidden sm:block">
            <h1 className="font-display font-bold text-2xl text-foreground tracking-tight italic">Suraksha Setu</h1>
            <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-[0.3em] -mt-1">Government Grade Security</p>
          </div>
        </div>

        <div className="flex items-center gap-8">
          <div className="hidden md:flex items-center gap-6">
            <a href="#features" className="text-sm font-bold text-muted-foreground hover:text-foreground transition-colors">Security Matrix</a>
            <a href="#" className="text-sm font-bold text-muted-foreground hover:text-foreground transition-colors">Protocols</a>
          </div>
          <Link
            to="/auth"
            className="px-6 py-2.5 rounded-full bg-secondary hover:bg-secondary/80 text-foreground text-sm font-bold transition-all border border-border/50"
          >
            Authenticate
          </Link>
        </div>
      </nav>

      <main className="relative z-10 pt-20 pb-32">
        <div className="max-w-7xl mx-auto px-8">
          <div className="grid lg:grid-cols-2 gap-16 items-center">
            <div className="animate-reveal-up text-left">
              <div className="inline-flex items-center gap-3 px-4 py-2 rounded-2xl bg-primary/[0.08] border border-primary/20 mb-8">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-primary"></span>
                </span>
                <span className="text-[10px] font-black uppercase tracking-[0.2em] text-primary">AES-256 Quantum-Resistant Bridge Active</span>
              </div>

              <h2 className="font-display font-black text-6xl md:text-8xl text-foreground leading-[0.9] mb-8 tracking-tighter">
                SECURE THE <br />
                <span className="text-primary italic">BRIDGE.</span><br />
                PROTECT THE DATA.
              </h2>

              <p className="text-lg text-muted-foreground max-w-xl mb-12 leading-relaxed font-medium">
                Suraksha Setu provides an unyielding corridor for your most sensitive intelligence. Encrypted at the source, protected in transit, and destroyed after delivery.
              </p>

              <div className="flex flex-col sm:flex-row items-center gap-6">
                <Link
                  to="/auth?mode=signup"
                  className="w-full sm:w-auto px-10 py-5 rounded-[2rem] bg-primary text-primary-foreground font-bold text-lg shadow-2xl shadow-primary/30 hover:bg-primary/90 hover:-translate-y-1 transition-all active:translate-y-0 flex items-center justify-center gap-3 group"
                >
                  Initiate Secure Transfer
                  <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                </Link>
                <div className="flex -space-x-3">
                  {[1, 2, 3, 4].map((i) => (
                    <div key={i} className="w-10 h-10 rounded-full border-2 border-background bg-secondary flex items-center justify-center overflow-hidden">
                      <img src={`https://i.pravatar.cc/100?img=${i + 10}`} alt="User" />
                    </div>
                  ))}
                  <div className="px-4 py-2.5 rounded-full bg-background/50 border border-border/40 backdrop-blur-md text-[10px] font-bold text-muted-foreground ml-6">
                    Trusted by <span className="text-foreground">10k+ Security Analysts</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="relative animate-scale-in hidden lg:block">
              <div className="absolute inset-0 bg-primary/20 rounded-[4rem] blur-[100px] animate-pulse" />
              <div className="relative glass-dark rounded-[4rem] p-12 border border-white/10 shadow-[0_0_100px_rgba(0,0,0,0.5)] overflow-hidden group">
                {/* Decorative scanning effect */}
                <div className="absolute top-0 left-0 w-full h-[2px] bg-primary/60 blur-sm animate-[scan_4s_linear_infinite]" />
                
                <div className="space-y-8">
                  <div className="flex items-center justify-between border-b border-white/5 pb-6">
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 rounded-xl bg-orange-500/20 flex items-center justify-center">
                        <Database className="w-5 h-5 text-orange-500" />
                      </div>
                      <div>
                        <p className="text-xs font-black uppercase tracking-widest text-white/40">File Identity</p>
                        <p className="text-sm font-bold text-white">confidential_intel.pdf</p>
                      </div>
                    </div>
                    <div className="px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20">
                      <p className="text-[10px] font-black uppercase text-emerald-500 tracking-tighter">Encrypted</p>
                    </div>
                  </div>

                  <div className="space-y-6">
                    <div className="h-2 w-full bg-white/5 rounded-full overflow-hidden">
                      <div className="h-full w-[65%] bg-primary shadow-[0_0_20px_rgba(var(--primary),0.5)] shimmer-bg" />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="p-4 rounded-2xl bg-white/5 border border-white/5">
                        <p className="text-[10px] uppercase font-black text-white/30 mb-1">Tunnel Speed</p>
                        <p className="text-xl font-bold text-white italic">1.2 GB/s</p>
                      </div>
                      <div className="p-4 rounded-2xl bg-white/5 border border-white/5">
                        <p className="text-[10px] uppercase font-black text-white/30 mb-1">Integrity</p>
                        <p className="text-xl font-bold text-white italic">SH-512</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      <section id="features" className="relative z-10 py-32 bg-secondary/30">
        <div className="max-w-7xl mx-auto px-8 text-center">
          <h3 className="text-[10px] font-black uppercase tracking-[0.5em] text-primary mb-6">Security Protocols</h3>
          <h2 className="font-display font-black text-4xl md:text-5xl text-foreground mb-20 tracking-tight leading-tight">
            NOTHING GETS IN.<br />
            NOTHING <span className="text-primary italic">LEAKS OUT.</span>
          </h2>

          <div className="grid md:grid-cols-3 gap-8">
            {features.map((f) => (
              <div key={f.title} className="p-10 rounded-[3rem] bg-card border border-border/60 hover:border-primary/40 hover:-translate-y-2 transition-all duration-500 text-left group">
                <div className={`w-14 h-14 rounded-2xl bg-secondary flex items-center justify-center mb-8 group-hover:scale-110 transition-transform duration-500 ${f.color}`}>
                  <f.icon className="w-8 h-8" />
                </div>
                <h4 className="text-2xl font-display font-bold text-foreground mb-4 italic">{f.title}</h4>
                <p className="text-sm text-muted-foreground leading-relaxed font-medium">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer className="relative z-10 py-12 border-t border-border/50">
        <div className="max-w-7xl mx-auto px-8 flex flex-col md:row items-center justify-between gap-6">
           <div className="flex items-center gap-3 grayscale opacity-50">
             <Shield className="w-5 h-5 text-foreground" />
             <span className="font-display font-bold text-sm tracking-tight italic">Suraksha Setu Security</span>
           </div>
           <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest">
             © 2026 MINISTRY OF SECURE TRANSIT. ALL RIGHTS RESERVED.
           </p>
        </div>
      </footer>
    </div>
  );
}
