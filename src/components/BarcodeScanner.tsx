import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { X, Camera } from 'lucide-react';

interface BarcodeScannerProps {
  onScan: (decodedText: string) => void;
  onClose: () => void;
}

const BarcodeScanner: React.FC<BarcodeScannerProps> = ({ onScan, onClose }) => {
  const [isReady, setIsReady] = useState(false);
  const [scannerError, setScannerError] = useState<string | null>(null);
  const html5QrCode = useRef<Html5Qrcode | null>(null);
  const isStopping = useRef(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  useEffect(() => {
    html5QrCode.current = new Html5Qrcode("reader");

    const startScanner = async () => {
      try {
        setScannerError(null);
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
        setScannerError("Kamera tidak dapat diakses. Pastikan izin kamera aktif dan tidak sedang dipakai aplikasi lain.");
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
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Pemindai Barcode dan QR"
      className="fixed inset-0 z-[999] bg-slate-950 flex flex-col items-center justify-center p-0 m-0 overflow-hidden"
    >
      {/* Target Box Overlay */}
      {!scannerError && (
        <div className="absolute inset-0 pointer-events-none flex items-center justify-center z-10">
          <div className="w-[240px] h-[240px] sm:w-[260px] sm:h-[260px] border-2 border-white/60 rounded-2xl relative shadow-[0_0_0_100vmax_rgba(2,6,23,0.65)]">
            {/* Scanning Line Animation */}
            <div className="absolute inset-x-4 top-0 h-0.5 bg-blue-500 animate-scan-slow" />
            
            {/* Corners */}
            <div className="absolute -top-1 -left-1 w-8 h-8 border-t-4 border-l-4 border-blue-500 rounded-tl-xl" />
            <div className="absolute -top-1 -right-1 w-8 h-8 border-t-4 border-r-4 border-blue-500 rounded-tr-xl" />
            <div className="absolute -bottom-1 -left-1 w-8 h-8 border-b-4 border-l-4 border-blue-500 rounded-bl-xl" />
            <div className="absolute -bottom-1 -right-1 w-8 h-8 border-b-4 border-r-4 border-blue-500 rounded-br-xl" />
          </div>
        </div>
      )}

      {/* Camera Feed */}
      <div id="reader" className="w-full h-full object-cover"></div>

      {/* Loading / Error State Overlay */}
      {(!isReady || scannerError) && (
        <div className="absolute inset-0 z-15 flex items-center justify-center p-6 bg-slate-950/90">
          <div className="bg-slate-900 border border-slate-700 rounded-xl p-6 max-w-xs w-full text-center space-y-3">
            {scannerError ? (
              <>
                <p className="text-sm font-bold text-white">Kamera Tidak Tersedia</p>
                <p className="text-xs text-slate-300 leading-relaxed">{scannerError}</p>
                <button
                  type="button"
                  onClick={stopScanner}
                  className="w-full min-h-[44px] px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold transition-colors"
                >
                  Tutup Pemindai
                </button>
              </>
            ) : (
              <>
                <div className="w-8 h-8 border-3 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto" />
                <p className="text-xs font-semibold text-slate-200">Mengaktifkan kamera pemindai...</p>
              </>
            )}
          </div>
        </div>
      )}

      {/* Top Header */}
      <div className="absolute top-0 inset-x-0 p-4 sm:p-6 flex items-center justify-between z-20 bg-gradient-to-b from-slate-950/90 to-transparent">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center">
            <Camera className="text-white w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-white font-bold text-sm tracking-tight leading-none uppercase">Scanner Vault</h3>
            <p className="text-slate-200 text-xs font-medium mt-1">
              {scannerError ? 'Kamera bermasalah' : isReady ? 'Siap memindai' : 'Menyiapkan kamera...'}
            </p>
          </div>
        </div>
        <button 
          type="button"
          onClick={stopScanner}
          aria-label="Tutup Pemindai Kamera"
          className="min-w-[44px] min-h-[44px] bg-slate-900/90 hover:bg-slate-800 rounded-xl flex items-center justify-center text-white transition-colors border border-slate-700 active:scale-95"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

      {/* Bottom Info */}
      {!scannerError && (
        <div className="absolute bottom-8 sm:bottom-12 inset-x-0 flex flex-col items-center justify-center z-20 px-6 pb-safe">
          <div className="bg-slate-900/95 border border-slate-700 p-4 rounded-xl max-w-xs w-full text-center">
            <p className="text-white text-xs font-bold uppercase tracking-wider mb-1">Pindai SKU / Rak</p>
            <p className="text-slate-200 text-xs">Arahkan kamera ke barcode untuk mencari data secara cepat.</p>
          </div>
        </div>
      )}
      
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
