import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { X, Camera } from 'lucide-react';

interface BarcodeScannerProps {
  onScan: (decodedText: string) => void;
  onClose: () => void;
}

const BarcodeScanner: React.FC<BarcodeScannerProps> = ({ onScan, onClose }) => {
  const [isReady, setIsReady] = useState(false);
  const html5QrCode = useRef<Html5Qrcode | null>(null);
  const isStopping = useRef(false);

  useEffect(() => {
    html5QrCode.current = new Html5Qrcode("reader");

    const startScanner = async () => {
      try {
        await html5QrCode.current?.start(
          { facingMode: "environment" },
          {
            fps: 15, // Increase FPS for smoother experience on flagship devices
            qrbox: (viewWidth, viewHeight) => {
              const minDim = Math.min(viewWidth, viewHeight);
              const boxSize = Math.floor(minDim * 0.7);
              return { width: boxSize, height: boxSize };
            },
            aspectRatio: 1
          },
          (decodedText) => {
            if (isStopping.current) return;
            isStopping.current = true;
            
            // 🔥 FIRE IMMEDIATELY - NO AWAIT
            onScan(decodedText); 
          },
          () => {} // silent errors
        );
        setIsReady(true);
      } catch (err) {
        console.error("Scanner error:", err);
      }
    };

    startScanner();

    return () => {
        // Cleanup happens in the background when the component unmounts
        const stopHardware = async () => {
            if (html5QrCode.current && html5QrCode.current.isScanning) {
                try {
                    await html5QrCode.current.stop();
                } catch (e) {
                    console.error("Async stop error:", e);
                }
            }
        };
        stopHardware();
    };
  }, []);

  const stopScanner = async () => {
    // Manual stop from the X button
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[999] bg-black flex flex-col items-center justify-center p-0 m-0 overflow-hidden">
      {/* Target Box Overlay */}
      <div className="absolute inset-0 pointer-events-none flex items-center justify-center z-10">
        <div className="w-[250px] h-[250px] border-2 border-white/50 rounded-3xl relative shadow-[0_0_0_100vmax_rgba(0,0,0,0.6)]">
          {/* Scanning Line Animation */}
          <div className="absolute inset-x-4 top-0 h-0.5 bg-blue-500 shadow-[0_0_15px_rgba(59,130,246,0.8)] animate-scan-slow" />
          
          {/* Corners */}
          <div className="absolute -top-1 -left-1 w-8 h-8 border-t-4 border-l-4 border-blue-500 rounded-tl-xl" />
          <div className="absolute -top-1 -right-1 w-8 h-8 border-t-4 border-r-4 border-blue-500 rounded-tr-xl" />
          <div className="absolute -bottom-1 -left-1 w-8 h-8 border-b-4 border-l-4 border-blue-500 rounded-bl-xl" />
          <div className="absolute -bottom-1 -right-1 w-8 h-8 border-b-4 border-r-4 border-blue-500 rounded-br-xl" />
        </div>
      </div>

      {/* Camera Feed */}
      <div id="reader" className="w-full h-full object-cover"></div>

      {/* Top Header */}
      <div className="absolute top-0 inset-x-0 p-6 flex items-center justify-between z-20 bg-gradient-to-b from-black/80 to-transparent">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-blue-600 rounded-2xl flex items-center justify-center shadow-lg shadow-blue-500/30">
            <Camera className="text-white w-5 h-5" />
          </div>
          <div>
            <h3 className="text-white font-black text-sm tracking-tight leading-none uppercase">Scanner Vault</h3>
            <p className="text-white/40 text-[10px] font-bold uppercase tracking-widest mt-1">Ready to scan...</p>
          </div>
        </div>
        <button 
          onClick={stopScanner}
          className="w-12 h-12 bg-white/10 backdrop-blur-md rounded-2xl flex items-center justify-center text-white/80 hover:bg-white/20 transition-all border border-white/10 active:scale-95"
        >
          <X className="w-6 h-6" />
        </button>
      </div>

      {/* Bottom Info */}
      <div className="absolute bottom-12 inset-x-0 flex flex-col items-center justify-center z-20 px-8">
        <div className="bg-black/40 backdrop-blur-xl border border-white/10 p-4 rounded-3xl max-w-xs w-full text-center">
          <p className="text-white/90 text-xs font-bold uppercase tracking-[0.1em] mb-1">Pindai SKU / Rak</p>
          <p className="text-white/40 text-[10px]">Arahkan kamera ke barcode untuk mencari data secara cepat.</p>
        </div>
      </div>
      
      <style>{`
        #reader {
          width: 100% !important;
          height: 100% !important;
        }
        #reader video {
          width: 100% !important;
          height: 100% !important;
          object-fit: cover !important;
        }
        @keyframes scan-slow {
          0%, 100% { top: 10% }
          50% { top: 90% }
        }
        .animate-scan-slow {
          animation: scan-slow 2s ease-in-out infinite;
        }
      `}</style>
    </div>
  );
};

export default BarcodeScanner;
