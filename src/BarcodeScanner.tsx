import React, { useRef, useEffect, useState } from 'react';
import { BrowserMultiFormatReader } from '@zxing/library';

interface BarcodeScannerProps {
  onScan: (code: string) => void;
  onClose: () => void;
}

export default function BarcodeScanner({ onScan, onClose }: BarcodeScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState('');
  const readerRef = useRef<BrowserMultiFormatReader | null>(null);

  useEffect(() => {
    const reader = new BrowserMultiFormatReader();
    readerRef.current = reader;

    reader.decodeFromVideoDevice(null, videoRef.current!, (result, err) => {
      if (result) {
        onScan(result.getText());
        reader.reset();
      }
      if (err && err.name !== 'NotFoundException') {
        console.error(err);
      }
    }).catch(e => {
      setError('Impossible d\'accéder à la caméra. Vérifiez les permissions.');
      console.error(e);
    });

    return () => {
      reader.reset();
    };
  }, [onScan]);

  return (
    <div className="fixed inset-0 bg-black/80 z-50 flex flex-col">
      <div className="flex items-center justify-between p-4 text-white">
        <h3 className="text-lg font-bold">Scanner un code-barres</h3>
        <button onClick={onClose} className="p-2 bg-white/20 rounded-full">✕</button>
      </div>
      
      <div className="flex-1 relative">
        {error ? (
          <div className="flex items-center justify-center h-full text-white text-center p-8">
            <div>
              <p className="text-lg font-bold mb-2">📷 Erreur caméra</p>
              <p className="text-sm opacity-80">{error}</p>
              <button onClick={onClose} className="mt-4 px-6 py-2 bg-white text-black rounded-xl font-bold">
                Fermer
              </button>
            </div>
          </div>
        ) : (
          <>
            <video ref={videoRef} className="w-full h-full object-cover" />
            {/* Cadre de visée */}
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="w-64 h-40 border-2 border-white rounded-lg relative">
                <div className="absolute top-0 left-0 w-6 h-6 border-t-4 border-l-4 border-indigo-500 rounded-tl" />
                <div className="absolute top-0 right-0 w-6 h-6 border-t-4 border-r-4 border-indigo-500 rounded-tr" />
                <div className="absolute bottom-0 left-0 w-6 h-6 border-b-4 border-l-4 border-indigo-500 rounded-bl" />
                <div className="absolute bottom-0 right-0 w-6 h-6 border-b-4 border-r-4 border-indigo-500 rounded-br" />
              </div>
            </div>
          </>
        )}
      </div>
      
      <div className="p-4 text-center text-white text-sm opacity-70">
        Placez le code-barres dans le cadre
      </div>
    </div>
  );
}
