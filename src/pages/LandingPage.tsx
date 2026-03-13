import { Shield, Lock, Globe, Zap } from 'lucide-react';
import { Link } from 'react-router-dom';
import heroBg from '@/assets/hero-bg.jpg';

const features = [
  {
    icon: Shield,
    title: 'AES-256 Encryption',
    desc: 'Military-grade encryption before your file ever leaves the browser.',
  },
  {
    icon: Lock,
    title: 'Self-Destruct Links',
    desc: 'Files auto-delete after expiry time or max download count.',
  },
  {
    icon: Zap,
    title: 'Malware Scanning',
    desc: 'Instant file signature scanning blocks executables and malware.',
  },
  {
    icon: Globe,
    title: 'Password Protection',
    desc: 'Add an extra layer of security to every share link.',
  },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-background cyber-mesh-bg overflow-hidden">
      {/* Background Blobs */}
      <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] rounded-full bg-primary/10 blur-[120px] animate-pulse pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] rounded-full bg-accent/5 blur-[120px] animate-pulse pointer-events-none" style={{ animationDelay: '1s' }} />
      
      {/* Nav */}
      <nav className="relative z-10 flex items-center justify-between px-6 py-4 border-b border-border glass">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-primary/10 border border-primary/30 flex items-center justify-center glow">
            <Shield className="w-5 h-5 text-cyber" />
          </div>
          <div>
            <span className="font-display font-bold text-lg text-gradient-cyber">SURKSHA SETU</span>
            <span className="block text-xs text-muted-foreground font-mono-cyber tracking-widest">SECURE FILE BRIDGE</span>
          </div>
        </div>
        <div className="flex gap-3">
          <Link
            to="/auth"
            className="px-4 py-2 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            Sign In
          </Link>
          <Link
            to="/auth?mode=signup"
            className="px-4 py-2 text-sm font-semibold rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-all glow font-display tracking-wide"
          >
            Get Started
          </Link>
        </div>
      </nav>

      {/* Hero */}
      <section className="relative min-h-[90vh] flex items-center justify-center overflow-hidden">
        <div
          className="absolute inset-0 bg-cover bg-center opacity-15"
          style={{ backgroundImage: `url(${heroBg})` }}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-background/0 via-background/50 to-background" />

        {/* Floating particles */}
        <div className="absolute top-20 left-20 w-2 h-2 rounded-full bg-primary/60 animate-float" style={{ animationDelay: '0s' }} />
        <div className="absolute top-40 right-32 w-1.5 h-1.5 rounded-full bg-accent/60 animate-float" style={{ animationDelay: '1s' }} />
        <div className="absolute bottom-40 left-40 w-1 h-1 rounded-full bg-primary/40 animate-float" style={{ animationDelay: '2s' }} />
        <div className="absolute bottom-20 right-20 w-2 h-2 rounded-full bg-accent/50 animate-float" style={{ animationDelay: '0.5s' }} />

        <div className="relative z-10 text-center px-6 max-w-4xl mx-auto animate-fade-in-up">
          {/* Badge */}
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-primary/30 bg-primary/10 mb-6">
            <div className="status-dot-active" />
            <span className="text-xs font-mono-cyber text-cyber tracking-widest">CERT-IN COMPLIANT SECURITY</span>
          </div>

          <h1 className="font-display font-bold text-5xl md:text-7xl mb-4 leading-tight">
            <span className="text-gradient-cyber">SURKSHA</span>
            <br />
            <span className="text-foreground">SETU</span>
          </h1>

          <p className="text-accent font-display font-semibold text-xl md:text-2xl mb-3 tracking-wide">
            सुरक्षित फ़ाइल साझाकरण
          </p>

          <p className="text-muted-foreground text-lg md:text-xl mb-2 max-w-2xl mx-auto">
            Share files safely. Prevent leaks.
          </p>
          <p className="text-muted-foreground/70 text-sm mb-10 max-w-xl mx-auto">
            AES-256 encrypted file sharing with self-destructing links, malware scanning, and password protection — built for India's digital security needs.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link
              to="/auth?mode=signup"
              className="px-8 py-3.5 rounded-lg bg-primary text-primary-foreground font-display font-semibold text-lg tracking-wide transition-all hover:scale-105 glow-strong cyber-clip"
            >
              Start Sharing Securely →
            </Link>
            <Link
              to="/auth"
              className="px-8 py-3.5 rounded-lg border border-primary/30 text-cyber font-display font-semibold text-lg tracking-wide transition-all hover:bg-primary/10"
            >
              Sign In
            </Link>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-3 gap-6 mt-16 max-w-lg mx-auto">
            {[
              { value: 'AES-256', label: 'ENCRYPTION' },
              { value: '100%', label: 'CLIENT-SIDE' },
              { value: 'ZERO', label: 'DATA LEAKS' },
            ].map((stat) => (
              <div key={stat.label} className="text-center">
                <div className="font-display font-bold text-2xl text-gradient-cyber">{stat.value}</div>
                <div className="text-xs font-mono-cyber text-muted-foreground tracking-widest mt-1">{stat.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="px-6 py-20 max-w-6xl mx-auto">
        <div className="text-center mb-12">
          <h2 className="font-display font-bold text-3xl md:text-4xl text-foreground mb-3">
            Defense-Grade <span className="text-gradient-cyber">Security Features</span>
          </h2>
          <p className="text-muted-foreground">Every file protected from upload to download</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {features.map((f) => (
            <div
              key={f.title}
              className="p-6 rounded-xl border border-border bg-card hover:border-primary/40 hover:glow transition-all group"
            >
              <div className="w-11 h-11 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center mb-4 group-hover:bg-primary/20 transition-colors">
                <f.icon className="w-5 h-5 text-cyber" />
              </div>
              <h3 className="font-display font-semibold text-lg text-foreground mb-2">{f.title}</h3>
              <p className="text-muted-foreground text-sm leading-relaxed">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="px-6 py-16 text-center">
        <div className="max-w-2xl mx-auto p-8 rounded-2xl border border-primary/20 bg-card/50 glass">
          <Shield className="w-12 h-12 text-cyber mx-auto mb-4 animate-float" />
          <h2 className="font-display font-bold text-3xl text-foreground mb-3">
            Ready to Share <span className="text-gradient-cyber">Securely?</span>
          </h2>
          <p className="text-muted-foreground mb-6">Join thousands protecting sensitive files across India</p>
          <Link
            to="/auth?mode=signup"
            className="inline-block px-8 py-3.5 rounded-lg bg-primary text-primary-foreground font-display font-semibold text-lg tracking-wide transition-all hover:scale-105 glow"
          >
            Create Free Account
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border px-6 py-6 text-center">
        <p className="text-muted-foreground text-sm font-mono-cyber">
          © 2024 SURKSHA SETU — <span className="text-cyber">Share files safely. Prevent leaks.</span>
        </p>
      </footer>
    </div>
  );
}
