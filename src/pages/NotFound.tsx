import { useLocation, Link, useNavigate } from "react-router-dom";
import { useEffect } from "react";
import { ShieldAlert, ArrowLeft, Home, Terminal, Activity } from "lucide-react";

const NotFound = () => {
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    console.error("404 Error: Non-existent sector accessed:", location.pathname);
  }, [location.pathname]);

  return (
    <div className="min-h-screen bg-background cyber-mesh-bg selection:bg-primary/30 text-foreground flex items-center justify-center p-6 relative overflow-hidden">
      {/* Background Decor */}
      <div className="fixed inset-0 pointer-events-none">
        <div className="absolute top-[-20%] right-[-10%] w-[60%] h-[60%] rounded-full bg-destructive/5 blur-[150px] animate-pulse" />
        <div className="absolute bottom-[-10%] left-[-10%] w-[40%] h-[40%] rounded-full bg-primary/5 blur-[120px] animate-pulse" />
      </div>

      <div className="relative z-10 w-full max-w-2xl text-center">
        <div className="animate-reveal-up">
           <div className="w-24 h-24 rounded-[2.5rem] bg-destructive/10 border border-destructive/20 flex items-center justify-center mx-auto mb-10 shadow-2xl relative group">
              <div className="absolute inset-0 bg-destructive/5 rounded-[2.5rem] animate-ping opacity-20" />
              <ShieldAlert className="w-12 h-12 text-destructive" />
           </div>

           <div className="inline-block px-4 py-1 rounded-full bg-destructive/10 border border-destructive/20 text-destructive text-[10px] font-black uppercase tracking-widest mb-6"> Error 404: Route Not Resolved </div>
           
           <h1 className="font-display font-black text-8xl mb-6 tracking-tight italic luxury-text">SECTOR GHOST.</h1>
           
           <p className="text-muted-foreground font-medium text-lg max-w-md mx-auto mb-12 leading-relaxed">
             The tactical coordinates for <code className="text-primary bg-primary/10 px-2 py-0.5 rounded font-mono text-sm">{location.pathname}</code> do not match any recognized sector in the Suraksha Setu database.
           </p>

           <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <button 
                onClick={() => navigate(-1)}
                className="w-full sm:w-auto flex items-center justify-center gap-3 px-8 py-4 rounded-2xl bg-secondary hover:bg-secondary/80 text-foreground font-black text-xs uppercase tracking-widest transition-all active:scale-95 border border-white/5"
              >
                <ArrowLeft className="w-4 h-4" />
                Return to Previous
              </button>
              <Link 
                to="/"
                className="w-full sm:w-auto flex items-center justify-center gap-3 px-8 py-4 rounded-2xl bg-primary text-primary-foreground font-black text-xs uppercase tracking-widest shadow-xl shadow-primary/20 hover:scale-105 transition-all active:scale-95"
              >
                <Home className="w-4 h-4" />
                Return to Base
              </Link>
           </div>

           <div className="mt-20 grid grid-cols-1 sm:grid-cols-3 gap-6">
              <div className="glass-dark p-6 rounded-[2rem] border border-white/5 text-left group hover:border-primary/20 transition-colors">
                 <Terminal className="w-5 h-5 text-primary mb-4 group-hover:scale-110 transition-transform" />
                 <h3 className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-2">Protocol Status</h3>
                 <p className="text-xs font-bold">Execution Terminated</p>
              </div>
              <div className="glass-dark p-6 rounded-[2rem] border border-white/5 text-left group hover:border-primary/20 transition-colors">
                 <Activity className="w-5 h-5 text-primary mb-4 group-hover:scale-110 transition-transform" />
                 <h3 className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-2">Integrity Check</h3>
                 <p className="text-xs font-bold">Coordinate Desync</p>
              </div>
              <div className="glass-dark p-6 rounded-[2rem] border border-white/5 text-left group hover:border-primary/20 transition-colors">
                 <ShieldAlert className="w-5 h-5 text-primary mb-4 group-hover:scale-110 transition-transform" />
                 <h3 className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-2">Security Hash</h3>
                 <p className="text-xs font-bold font-mono">0x404_NULL_REF</p>
              </div>
           </div>
        </div>
      </div>

      {/* Footer Security Note */}
      <div className="fixed bottom-10 left-0 w-full flex justify-center pointer-events-none">
        <div className="px-6 py-3 rounded-full glass-dark border border-white/5 flex items-center gap-3 shadow-xl">
           <div className="w-2 h-2 rounded-full bg-destructive animate-pulse" />
           <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Certified Secure Gateway v2.1.0 • System Error Logged</span>
        </div>
      </div>
    </div>
  );
};

export default NotFound;
