import React, { useState, useEffect, useMemo, useRef } from 'react';
import { supabase } from './lib/supabase';
import { Routes, Route, useNavigate, useLocation, Link } from 'react-router-dom';
import {
  Package,
  Layers,
  Search,
  Plus,
  Trash2,
  Edit3,
  LogOut,
  ChevronRight,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  X,
  User as UserIcon,
  MapPin,
  List,
  History,
  Info,
  Settings,
  ShieldCheck,
  ChevronLeft,
  XCircle,
  ChevronFirst,
  ChevronLast,
  FileText,
  Save,
  RefreshCw,
  Camera,
  Construction,
  Printer,
  Copy,
  Download,
  RotateCcw,
  Clock,
  ExternalLink
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import * as XLSX from 'xlsx';
import AdminPanel from './AdminPanel';
import BarcodeScanner from './components/BarcodeScanner';
import { get as idbGet, set as idbSet } from 'idb-keyval';

// --- Constants ---
const ADMIN_EMAILS = [
  'jgilbeth92@gmail.com',
  'kalindosukses4@gmail.com',
  '952250hendryk22@gmail.com'
];

// --- Types ---
interface InventoryItem {
  id: string;
  shelfId: string;
  sku: string;
  qty: number;
  userEmail: string;
  subType?: string;
  timestamp: string;
  editHistory?: any[];
}

interface SKUMaster {
  skuCode: string;
  description: string;
}

interface RackMaster {
  rackCode: string;
  id: string;
  rak: string;
}

interface Toast {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
}

interface ScanVerification {
  id: string;
  sku: string;
  shelf_id: string;
  user_email: string;
  scanned_at: string;
}

// --- Main App Component ---
// --- Layout Component ---
interface MainLayoutProps {
  children: React.ReactNode;
  user: any;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  searchType: 'sku' | 'rak';
  setSearchType: (type: 'sku' | 'rak') => void;
  isSearchTypeOpen: boolean;
  setIsSearchTypeOpen: (val: boolean) => void;
  isDeleting: any;
  setIsDeleting: (val: any) => void;
  handleDelete: (id: string) => void;
  toasts: any[];
  isAdmin: boolean;
  isSyncing: boolean;
  duplicateWarning: any;
  setDuplicateWarning: (val: any) => void;
  duplicateRejected?: { show: boolean; rackCode: string; sku: string; existingRack?: string; stageLabel?: string; reason?: 'same_rack' | 'different_rack' };
  setDuplicateRejected?: (val: { show: boolean; rackCode: string; sku: string; existingRack?: string; stageLabel?: string; reason?: 'same_rack' | 'different_rack' }) => void;
  confirmOverwrite: () => void;
  onRefresh: (config: any) => void;
  onScanClick: () => void;
  onVerifyClick: () => void;
}

const MainLayout = ({
  children, user, activeTab, setActiveTab, searchQuery, setSearchQuery, searchType, setSearchType,
  isSearchTypeOpen, setIsSearchTypeOpen,
  isDeleting, setIsDeleting, handleDelete, toasts, isAdmin, isSyncing,
  duplicateWarning, setDuplicateWarning, duplicateRejected, setDuplicateRejected, confirmOverwrite, onRefresh, onScanClick, onVerifyClick
}: MainLayoutProps) => {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (duplicateRejected?.show) {
        setDuplicateRejected?.({ show: false, rackCode: '', sku: '' });
      } else if (isDeleting) {
        setIsDeleting(null);
      } else if (isSearchTypeOpen) {
        setIsSearchTypeOpen(false);
      }
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [duplicateRejected?.show, isDeleting, isSearchTypeOpen, setDuplicateRejected, setIsDeleting, setIsSearchTypeOpen]);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Sticky Header */}
      <header className="sticky top-0 z-40 bg-white border-b border-slate-200">
        <div className="max-w-5xl mx-auto w-full px-4 sm:px-6 py-3">
          <div className="flex items-center justify-between gap-3 mb-3">
            <Link to="/" onClick={() => setActiveTab('dashboard')} className="flex items-center gap-2.5 group min-w-0">
              <div className="w-8 h-8 bg-slate-900 rounded-lg flex items-center justify-center text-white text-xs font-semibold tracking-tight shrink-0">
                WV
              </div>
              <h1 className="text-base sm:text-lg font-semibold text-slate-900 tracking-tight group-hover:text-blue-600 transition-colors truncate">
                QR SKU Finder
              </h1>
            </Link>
            <div className="flex items-center gap-2 shrink-0">
              {isSyncing && (
                <div className="flex items-center gap-1.5 px-2.5 py-1 bg-slate-100 text-slate-700 rounded-md border border-slate-200">
                  <span className="w-1.5 h-1.5 bg-blue-600 rounded-full" aria-hidden="true" />
                  <span className="text-xs font-medium">Sinkronisasi</span>
                </div>
              )}
              <div className="hidden sm:flex flex-col items-end leading-tight mr-1">
                <span className="text-xs font-medium text-slate-900">{user.displayName || 'Operator'}</span>
                <span className="text-xs text-slate-500 font-mono truncate max-w-[180px]">{user.email}</span>
              </div>
              <button
                type="button"
                onClick={() => onRefresh({ skus: true, inventory: true, racks: false })}
                className={`min-w-[44px] min-h-[44px] rounded-lg border border-slate-200 flex items-center justify-center transition-colors ${isSyncing ? 'text-blue-600 bg-blue-50 border-blue-200' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`}
                title="Muat Ulang Data"
                aria-label="Muat Ulang Data"
              >
                <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} strokeWidth={1.5} aria-hidden="true" />
              </button>
              <div className="w-10 h-10 bg-slate-900 rounded-lg flex items-center justify-center text-white font-medium text-xs overflow-hidden border border-slate-800 shrink-0">
                {user.photoURL ? (
                  <img src={user.photoURL} alt="Foto profil operator" width={40} height={40} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                ) : (
                  <span aria-label="Inisial operator">{user.email?.[0].toUpperCase()}</span>
                )}
              </div>
            </div>
          </div>

          {/* Search Bar (Only on dashboard) */}
          {activeTab === 'dashboard' && location.pathname === '/' && (
            <div className="flex items-center gap-2">
              <div className="flex-1 min-w-0 relative flex items-center bg-slate-50 border border-slate-200 rounded-lg focus-within:bg-white focus-within:border-blue-600 focus-within:ring-2 focus-within:ring-blue-600/15 transition-colors">
                {/* Search Type Selector */}
                <div className="relative shrink-0 pl-1">
                  <button
                    type="button"
                    onClick={() => setIsSearchTypeOpen(!isSearchTypeOpen)}
                    className="min-h-[36px] flex items-center gap-1.5 bg-white hover:bg-slate-100 transition-colors rounded-md border border-slate-200 py-1.5 px-2.5 text-slate-800 font-medium text-xs"
                    aria-label="Pilih Jenis Pencarian"
                    aria-expanded={isSearchTypeOpen}
                    aria-haspopup="listbox"
                  >
                    <span className="font-mono uppercase">{searchType}</span>
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={`text-slate-500 transition-transform ${isSearchTypeOpen ? 'rotate-180' : ''}`} aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
                  </button>

                  <AnimatePresence>
                    {isSearchTypeOpen && (
                      <motion.div
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                        role="listbox"
                        aria-label="Jenis pencarian"
                        className="absolute top-full left-0 mt-2 w-48 bg-white rounded-lg shadow-md border border-slate-200 overflow-hidden z-50 p-1 space-y-1"
                      >
                        <button
                          type="button"
                          role="option"
                          aria-selected={searchType === 'sku'}
                          onClick={() => { setSearchType('sku'); setIsSearchTypeOpen(false); }}
                          className={`w-full min-h-[40px] text-left px-3 py-2 rounded-md text-xs font-medium transition-colors flex items-center justify-between ${searchType === 'sku' ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100'}`}
                        >
                          <span>Cari kode SKU</span>
                          {searchType === 'sku' && <CheckCircle2 className="w-4 h-4 text-white" strokeWidth={1.5} aria-hidden="true" />}
                        </button>
                        <button
                          type="button"
                          role="option"
                          aria-selected={searchType === 'rak'}
                          onClick={() => { setSearchType('rak'); setIsSearchTypeOpen(false); }}
                          className={`w-full min-h-[40px] text-left px-3 py-2 rounded-md text-xs font-medium transition-colors flex items-center justify-between ${searchType === 'rak' ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100'}`}
                        >
                          <span>Cari lokasi rak</span>
                          {searchType === 'rak' && <CheckCircle2 className="w-4 h-4 text-white" strokeWidth={1.5} aria-hidden="true" />}
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {isSearchTypeOpen && (
                  <div className="fixed inset-0 z-40" onClick={() => setIsSearchTypeOpen(false)} />
                )}

                <Search className="w-4 h-4 text-slate-400 ml-2 shrink-0" strokeWidth={1.5} aria-hidden="true" />
                <input
                  type="text"
                  aria-label={searchType === 'sku' ? "Cari kode atau nama SKU" : "Cari koordinat rak"}
                  placeholder={searchType === 'sku' ? "Cari kode atau nama SKU" : "Cari koordinat rak"}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full min-w-0 min-h-[44px] py-2 pl-2 pr-2 bg-transparent text-slate-900 placeholder:text-slate-500 outline-none text-sm font-normal"
                />

                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 rounded-md mr-1 shrink-0 transition-colors"
                    title="Bersihkan Pencarian"
                    aria-label="Bersihkan Pencarian"
                  >
                    <X className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={onScanClick}
                className="min-h-[44px] min-w-[44px] px-3.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg flex items-center justify-center gap-2 font-medium text-xs shrink-0 transition-colors"
                title="Pindai Barcode / QR"
                aria-label="Pindai Barcode atau QR"
              >
                <Camera className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                <span className="hidden sm:inline">Pindai</span>
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Main Content Area dengan Scroll Padding agar tidak tertutup Bottom Nav */}
      <main className="flex-1 px-3 py-4 sm:p-6 pb-28 sm:pb-32 max-w-5xl mx-auto w-full min-w-0">
        {children}
      </main>

      {/* Persistent Bottom Nav */}
      <nav aria-label="Navigasi Utama" className="fixed bottom-0 left-0 right-0 bg-white/95 backdrop-blur-md border-t border-slate-200 z-40 pb-safe sm:pb-0 sm:max-w-md sm:mx-auto sm:border sm:bottom-4 sm:rounded-2xl sm:shadow-lg">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center h-16 sm:h-18 max-w-md mx-auto px-3 sm:px-4 gap-2">
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => { setActiveTab('dashboard'); navigate('/'); }}
              aria-current={activeTab === 'dashboard' && location.pathname === '/' ? 'page' : undefined}
              className={`flex flex-col items-center justify-center min-w-[72px] min-h-[48px] px-2 py-1 rounded-xl transition-colors ${activeTab === 'dashboard' && location.pathname === '/' ? 'text-blue-700 bg-blue-50 font-bold' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'}`}
            >
              <List className="w-5 h-5 mb-0.5" aria-hidden="true" />
              <span className="text-[11px] font-bold tracking-tight">Dasbor</span>
            </button>
          </div>

          {/* Tombol Pemetaan Besar & Nyaman untuk Jempol */}
          <div className="flex justify-center relative">
            <button
              type="button"
              onClick={() => {
                if (activeTab === 'mapping') {
                  setActiveTab('dashboard');
                  navigate('/');
                } else {
                  setActiveTab('mapping');
                }
              }}
              className={`-mt-4 sm:-mt-5 h-13 sm:h-14 min-h-[52px] sm:min-h-[56px] px-5 sm:px-7 rounded-2xl font-bold text-sm tracking-wide transition-all flex items-center justify-center gap-2 shadow-md active:scale-95 border-2 border-white relative z-10 ${activeTab === 'mapping'
                ? 'bg-slate-900 text-white hover:bg-slate-800'
                : 'bg-blue-600 text-white hover:bg-blue-700'
                }`}
              aria-label={activeTab === 'mapping' ? "Tutup Pemetaan" : "Buka Stasiun Pemetaan"}
            >
              {activeTab === 'mapping' ? (
                <>
                  <X className="w-5 h-5 stroke-[2.5]" aria-hidden="true" />
                  <span>Tutup</span>
                </>
              ) : (
                <>
                  <Plus className="w-5 h-5 stroke-[2.5]" aria-hidden="true" />
                  <span>Pemetaan</span>
                </>
              )}
            </button>
          </div>

          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => { setActiveTab('settings'); navigate('/'); }}
              aria-current={activeTab === 'settings' ? 'page' : undefined}
              className={`flex flex-col items-center justify-center min-w-[72px] min-h-[48px] px-2 py-1 rounded-xl transition-colors ${activeTab === 'settings' ? 'text-blue-700 bg-blue-50 font-bold' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'}`}
            >
              <Settings className="w-5 h-5 mb-0.5" aria-hidden="true" />
              <span className="text-[11px] font-bold tracking-tight">Pengaturan</span>
            </button>
          </div>
        </div>
      </nav>

      {/* Confirmation Modals */}
      <AnimatePresence>
        {isDeleting && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Konfirmasi hapus data"
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-slate-900/55"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 20 }}
              className="relative bg-white p-5 sm:p-6 rounded-2xl shadow-xl max-w-sm w-full text-center border border-slate-200"
            >
              <div className="bg-red-50 w-14 h-14 rounded-2xl border border-red-200 flex items-center justify-center mx-auto mb-4">
                <AlertCircle className="text-red-600 w-7 h-7" aria-hidden="true" />
              </div>
              <h3 className="text-lg font-bold text-slate-900 mb-1 leading-tight">Hapus Data Ini?</h3>
              <p className="text-slate-600 text-xs mb-4 font-medium">Data pemetaan berikut akan dihapus dari sistem gudang:</p>

              {/* Detail Info Card */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 mb-5 text-left space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">Lokasi / Rak</span>
                  <span className="bg-blue-50 text-blue-700 border border-blue-200 font-mono font-bold text-sm px-2.5 py-0.5 rounded-md">{isDeleting.shelfId}</span>
                </div>
                <div className="flex items-start justify-between gap-2 pt-2 border-t border-slate-200">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 shrink-0">Nama SKU</span>
                  <span className="font-bold text-slate-900 text-sm text-right break-all">{isDeleting.sku}</span>
                </div>
                {isDeleting.qty !== undefined && (
                  <div className="flex items-center justify-between pt-2 border-t border-slate-200">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">Jumlah</span>
                    <span className="font-semibold text-slate-700 text-xs">{isDeleting.qty} pcs</span>
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => handleDelete(isDeleting.id)}
                  className="w-full min-h-[44px] bg-red-600 hover:bg-red-700 text-white font-bold py-3 rounded-xl active:scale-[0.98] transition-all text-sm"
                >
                  Konfirmasi Hapus
                </button>
                <button
                  type="button"
                  onClick={() => setIsDeleting(null)}
                  className="w-full min-h-[44px] py-2.5 text-slate-700 hover:text-slate-900 hover:bg-slate-100 rounded-xl font-bold text-xs transition-colors"
                >
                  Batal
                </button>
              </div>
            </motion.div>
          </div>
        )}

        {/* Modal Alert Penolakan Duplikasi Rak & SKU */}
        {duplicateRejected?.show && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Penolakan duplikasi rak dan SKU"
            className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-slate-900/60"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 16 }}
              className="relative bg-white p-5 sm:p-6 rounded-2xl shadow-xl max-w-md w-full text-left border border-rose-200 space-y-4 max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-start gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600 shrink-0">
                  <AlertCircle className="w-6 h-6" aria-hidden="true" />
                </div>
                <div>
                  <span className="inline-block px-2.5 py-0.5 rounded text-[11px] font-bold uppercase tracking-wider bg-rose-100 text-rose-800 mb-1">
                    Gagal: Duplikasi Terdeteksi
                  </span>
                  <h3 className="text-lg font-bold text-slate-900 leading-snug">
                    {duplicateRejected.reason === 'different_rack' ? 'SKU Sudah Ada di Rak Lain!' : 'Pemetaan Ditolak!'}
                  </h3>
                  <p className="text-xs text-slate-600 font-medium mt-0.5">
                    {duplicateRejected.reason === 'different_rack'
                      ? `Barang dengan SKU ini sudah terdaftar pada koordinat rak lain di ${duplicateRejected.stageLabel || 'tahap ini'}.`
                      : `Kombinasi Lokasi Rak dan SKU ini sudah ada di ${duplicateRejected.stageLabel || 'tahap ini'}.`}
                  </p>
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2.5">
                {duplicateRejected.reason === 'different_rack' ? (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">Rak yang Diinput:</span>
                      <span className="font-mono font-bold text-sm bg-white px-2.5 py-1 rounded-lg border border-slate-200 text-slate-800">
                        {duplicateRejected.rackCode}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-rose-700">Sudah Ada di Rak:</span>
                      <span className="font-mono font-bold text-sm bg-rose-50 px-2.5 py-1 rounded-lg border border-rose-200 text-rose-800">
                        {duplicateRejected.existingRack || '-'}
                      </span>
                    </div>
                  </>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">Koordinat Rak:</span>
                    <span className="font-mono font-bold text-sm bg-white px-2.5 py-1 rounded-lg border border-slate-200 text-blue-700">
                      {duplicateRejected.rackCode}
                    </span>
                  </div>
                )}
                <div className="pt-2.5 border-t border-slate-200">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block mb-1">Identifikasi SKU</span>
                  <div className="font-bold text-xs sm:text-sm text-slate-900 bg-white p-2.5 rounded-lg border border-slate-200 break-all">
                    {duplicateRejected.sku}
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-slate-200">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">Tahap Diperiksa:</span>
                  <span className="font-mono font-bold text-xs bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-200 text-blue-800">
                    {duplicateRejected.stageLabel || '-'}
                  </span>
                </div>
              </div>

              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-950 leading-relaxed space-y-1">
                <div className="font-bold text-amber-950 flex items-center gap-1.5">
                  <Info className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  Aturan Gudang:
                </div>
                {duplicateRejected.reason === 'different_rack' ? (
                  <>
                    <div>• Dalam satu tahap, satu SKU <strong>hanya boleh terdaftar di 1 koordinat rak</strong>.</div>
                    <div>• SKU ini sudah terdaftar pada rak <strong>{duplicateRejected.existingRack}</strong> ({duplicateRejected.stageLabel || 'tahap ini'}).</div>
                    <div className="text-rose-800 font-bold pt-1">• Data ini otomatis DITOLAK dan TIDAK disimpan ke database Supabase.</div>
                  </>
                ) : (
                  <>
                    <div>• Satu rak <strong>bisa memuat banyak SKU berbeda</strong> (tetap diizinkan).</div>
                    <div>• Namun SKU yang <strong>sama persis</strong> tidak boleh didaftarkan ulang pada rak yang sama <strong>di tahap yang sama</strong>.</div>
                    <div className="text-rose-800 font-bold pt-1">• Data ini otomatis DITOLAK dan TIDAK disimpan ke database Supabase.</div>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={() => setDuplicateRejected?.({ show: false, rackCode: '', sku: '' })}
                className="w-full min-h-[44px] bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs uppercase tracking-wider py-3 px-4 rounded-xl transition-colors cursor-pointer"
              >
                Mengerti & Periksa Kembali
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Toast System */}
      <div className="fixed top-24 left-1/2 -translate-x-1/2 z-[110] pointer-events-none flex flex-col items-center w-[85%] max-w-sm">
        <AnimatePresence>
          {toasts.map(toast => (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: -40, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -20, scale: 0.9 }}
              className={`px-5 py-3.5 rounded-xl shadow-2xl flex items-center gap-3 w-full border ${toast.type === 'success' ? 'bg-emerald-900 border-emerald-500 text-white' :
                toast.type === 'error' ? 'bg-red-900 border-red-500 text-white' : 'bg-slate-800 border-slate-600 text-white'
                }`}
            >
              <div className={`w-3.5 h-3.5 rounded-full flex-shrink-0 ${toast.type === 'success' ? 'bg-emerald-400' :
                toast.type === 'error' ? 'bg-red-400' : 'bg-slate-400'
                }`} />
              <p className="text-[13px] font-bold tracking-tight">{toast.message}</p>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
};

const MAPPING_STAGES = ['inventory', 'inventory2', 'inventory3', 'inventory4', 'inventory5'] as const;
type MappingStage = (typeof MAPPING_STAGES)[number];

// --- Mode Pemetaan: Manual (seperti sekarang) vs Otomatis (ID & Rak bergulir) ---
type MappingMode = 'manual' | 'auto';

interface AutoMappingConfig {
  prefix: string;      // contoh: A1
  start: number;       // nomor rak awal
  max: number;         // batas nomor rak per prefix (contoh 3000 -> A1-3000, tidak ada A1-3001)
  pad: number;         // jumlah digit (2 -> 01, 02, ... 30)
  prefixes: string[];  // daftar prefix yang boleh dipilih staf (A1, A2, ...)
}

const DEFAULT_AUTO_MAPPING: AutoMappingConfig = {
  prefix: 'A1',
  start: 1,
  max: 3000,
  pad: 2,
  prefixes: ['A1', 'A2', 'A3', 'A4', 'A5']
};

const normalizeAutoMapping = (raw: any): AutoMappingConfig => {
  const src = raw && typeof raw === 'object' ? raw : {};
  const toInt = (value: any, fallback: number, min: number, max: number) => {
    const num = Number(value);
    if (!Number.isFinite(num)) return fallback;
    return Math.min(max, Math.max(min, Math.round(num)));
  };
  const pad = toInt(src.pad, DEFAULT_AUTO_MAPPING.pad, 1, 4);
  const start = toInt(src.start, DEFAULT_AUTO_MAPPING.start, 1, 99999);
  const max = toInt(src.max, Math.max(start, DEFAULT_AUTO_MAPPING.max), start, 99999);
  const prefix = typeof src.prefix === 'string' && src.prefix.trim()
    ? src.prefix.trim().toUpperCase()
    : DEFAULT_AUTO_MAPPING.prefix;
  const extraPrefixes = Array.isArray(src.prefixes)
    ? src.prefixes.map((p: any) => String(p || '').trim().toUpperCase()).filter(Boolean)
    : [];
  const prefixes = Array.from(new Set([prefix, ...extraPrefixes]));
  return {
    prefix,
    start,
    max,
    pad,
    prefixes: prefixes.length ? prefixes : [...DEFAULT_AUTO_MAPPING.prefixes]
  };
};

const formatAutoRackNumber = (value: number, pad: number) =>
  String(Math.max(0, Math.round(value))).padStart(Math.min(4, Math.max(1, pad)), '0');

// Indeks rak terpakai untuk SATU tabel tahap saja
// (Tahap 1 = inventory, Tahap 2 = inventory2, Tahap 3 = inventory3, dst).
// Hasil: Map<prefix, Map<nomor, SKU pemilik>>.
// Dibandingkan sebagai ANGKA supaya B1-34 dianggap sama dengan B1-034,
// dan sengaja dihitung per tabel: data Tahap 1 tidak boleh tercampur ke Tahap 2 dan sebaliknya.
const buildMappedSlotIndex = (items: InventoryItem[]) => {
  const map = new Map<string, Map<number, string>>();
  for (const item of items) {
    const parts = String(item.shelfId || '').toUpperCase().split('-');
    if (parts.length < 2) continue;
    const prefix = parts[0].trim();
    const num = parseInt(parts[1], 10);
    if (!prefix || !Number.isFinite(num)) continue;
    const owner = String(item.sku || '').trim();
    const bucket = map.get(prefix);
    if (bucket) {
      if (!bucket.has(num)) bucket.set(num, owner);
    } else {
      map.set(prefix, new Map<number, string>([[num, owner]]));
    }
  }
  return map;
};

export default function App() {
  const navigate = useNavigate();
  const location = useLocation();
  const [user, setUser] = useState<any>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [inventory2, setInventory2] = useState<InventoryItem[]>([]);
  const [inventory3, setInventory3] = useState<InventoryItem[]>([]);
  const [inventory4, setInventory4] = useState<InventoryItem[]>([]);
  const [inventory5, setInventory5] = useState<InventoryItem[]>([]);
  const [allInventoryMaster, setAllInventoryMaster] = useState<{ id: string, shelfId: string, sku: string }[]>([]);
  const [stageSettings, setStageSettings] = useState<{ [key: string]: boolean }>({
    all_master: true, inventory: false, inventory2: false, inventory3: false, inventory4: false, inventory5: false, verifications: true
  });
  const [dashboardView, setDashboardView] = useState<'inventory' | 'inventory2' | 'inventory3' | 'inventory4' | 'inventory5' | 'all_master' | 'verifications' | 'duplicate_sku' | 'duplicate_shelf' | 'print_sku'>('all_master');

  // Print Queue & History States
  const [printQueue, setPrintQueue] = useState<{ id: string; shelf_id: string; sku: string; created_at?: string; created_by?: string }[]>([]);
  const [printHistory, setPrintHistory] = useState<{ id: string; title: string; total_items: number; items: { shelf_id: string; sku: string }[]; created_at: string; created_by?: string }[]>([]);
  const [isLoadingPrintQueue, setIsLoadingPrintQueue] = useState(false);
  const [printSubTab, setPrintSubTab] = useState<'queue' | 'picker' | 'history'>('queue');
  const [printPage, setPrintPage] = useState<number>(1);
  const [printPageSize, setPrintPageSize] = useState<number>(100);
  const [showAddPrintModal, setShowAddPrintModal] = useState(false);
  const [addPrintMode, setAddPrintMode] = useState<'bulk' | 'single'>('bulk');
  const [bulkPrintInput, setBulkPrintInput] = useState('');
  const [singlePrintSku, setSinglePrintSku] = useState('');
  const [singlePrintShelf, setSinglePrintShelf] = useState('');
  const [isSubmittingPrint, setIsSubmittingPrint] = useState(false);
  const [showResetConfirmModal, setShowResetConfirmModal] = useState(false);
  const [isResettingPrint, setIsResettingPrint] = useState(false);
  const [previewHistorySession, setPreviewHistorySession] = useState<{ id: string; title: string; total_items: number; items: { shelf_id: string; sku: string }[]; created_at: string; created_by?: string } | null>(null);

  // Stage Item Picker States (Pilih satu-satu dari Tahap 1, 2, dst)
  const [pickerSelectedIds, setPickerSelectedIds] = useState<Set<string>>(new Set());
  const [pickerStage, setPickerStage] = useState<'inventory' | 'inventory2' | 'inventory3' | 'inventory4' | 'inventory5' | 'all'>('inventory');
  const [pickerSearch, setPickerSearch] = useState<string>('');
  const [pickerPage, setPickerPage] = useState<number>(1);
  const [pickerPageSize, setPickerPageSize] = useState<number>(50);
  // Begitu operator memilih tahap sendiri, picker berhenti mengikuti tahap aktif admin
  const pickerStageManualRef = useRef(false);
  const [activeMappingStage, setActiveMappingStage] = useState<MappingStage>('inventory');
  const getStageLabel = (stageKey: string) =>
    stageKey === 'inventory' ? 'Tahap 1' : `Tahap ${stageKey.replace('inventory', '')}`;

  // Mode Pemetaan (diatur admin, tersinkron real-time ke semua operator)
  const [mappingMode, setMappingMode] = useState<MappingMode>('manual');
  const [autoMappingConfig, setAutoMappingConfig] = useState<AutoMappingConfig>(DEFAULT_AUTO_MAPPING);
  // Pilihan staf pada mode otomatis (prefix & batas rak per prefix bisa diganti kapan saja)
  const [autoPrefix, setAutoPrefix] = useState<string>(DEFAULT_AUTO_MAPPING.prefix);
  // Kolom angka disimpan sebagai teks supaya staf bisa menghapus isinya kapan saja.
  // Teks kosong ('') = pakai default admin, bukan dipaksa jadi 1.
  const [autoMaxInput, setAutoMaxInput] = useState<string>(String(DEFAULT_AUTO_MAPPING.max));
  const [autoStartInput, setAutoStartInput] = useState<string>('');
  const autoPrefixInputRef = useRef<HTMLInputElement>(null);
  const autoStartInputRef = useRef<HTMLInputElement>(null);
  const autoMaxInputRef = useRef<HTMLInputElement>(null);
  const mappingModeRef = useRef<MappingMode>('manual');

  // Ubah nilai kolom angka dari tombol/program (null / '' = kosongkan -> pakai default admin)
  const applyAutoMax = (value: number | null) => {
    setAutoMaxInput(value === null ? '' : String(value));
  };
  const applyAutoStart = (value: number | null) => {
    setAutoStartInput(value === null ? '' : String(value));
  };

  useEffect(() => {
    mappingModeRef.current = mappingMode;
  }, [mappingMode]);

  // Konfigurasi dari admin berubah -> ikuti prefix & batas rak baru
  useEffect(() => {
    setAutoPrefix(autoMappingConfig.prefix);
    applyAutoMax(autoMappingConfig.max);
    applyAutoStart(null);
  }, [autoMappingConfig.prefix, autoMappingConfig.max]);
  const [editingDupDashboardItem, setEditingDupDashboardItem] = useState<{
    id: string;
    shelfId: string;
    sku: string;
    userEmail: string;
    _stageTable: string;
    _stageLabel: string;
    editHistory?: any[];
  } | null>(null);
  const [editDupDashboardForm, setEditDupDashboardForm] = useState({ idPart: '', rakPart: '', kemasanPart: '', sku: '' });
  const [isSavingDupDashboardEdit, setIsSavingDupDashboardEdit] = useState(false);
  const [dashboardSort, setDashboardSort] = useState<'date' | 'rak' | 'rak_desc' | 'kolom' | 'level'>('rak');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchType, setSearchType] = useState<'sku' | 'rak'>('sku');
  const [isSearchTypeOpen, setIsSearchTypeOpen] = useState(false);

  const extractSKU = (query: string): string => {
    if (query) {
      if (query.includes('\t')) {
        const parts = query.split('\t');
        if (parts.length >= 2) return parts[1].trim();
      } else {
        const parts = query.split(' ');
        if (parts.length >= 3 && parts[0].includes('-') && parts[0].length === 10) {
          return parts[1].trim();
        }
      }
    }
    return query;
  };

  const handleSetSearchQuery = (query: string) => {
    setSearchQuery(extractSKU(query));
  };

  useEffect(() => {
    if (dashboardView === 'all_master' && !stageSettings.all_master) {
      // Tab tahap non-aktif disembunyikan, jadi selalu kembali ke tahap pemetaan aktif
      setDashboardView(activeMappingStage);
    } else if (dashboardView === 'verifications' && !stageSettings.verifications) {
      if (stageSettings.all_master) setDashboardView('all_master');
      else setDashboardView(activeMappingStage);
    }
  }, [stageSettings, dashboardView, activeMappingStage]);

  // Dashboard mengikuti tahap pemetaan aktif secara otomatis (real time dari panel admin)
  const dashboardViewRef = useRef<typeof dashboardView>(dashboardView);
  useEffect(() => {
    dashboardViewRef.current = dashboardView;
  }, [dashboardView]);

  useEffect(() => {
    const currentView = dashboardViewRef.current;
    if (currentView === activeMappingStage) return;
    // Hanya ikut pindah jika sedang melihat data tahap atau master, bukan tab kerja lain
    const followsStage = MAPPING_STAGES.includes(currentView as MappingStage) || currentView === 'all_master';
    if (!followsStage) return;
    setDashboardView(activeMappingStage);
  }, [activeMappingStage]);

  // Picker Cetak SKU ikut tahap pemetaan aktif secara real time.
  // Begitu operator memilih tahap sendiri, pilihan manual itu yang dipakai
  // sampai ia keluar dari sub-tab picker.
  useEffect(() => {
    if (printSubTab !== 'picker') {
      pickerStageManualRef.current = false;
      return;
    }
    if (pickerStageManualRef.current) return;
    setPickerStage(activeMappingStage);
    setPickerPage(1);
  }, [activeMappingStage, printSubTab]);

  const [activeTab, setActiveTab] = useState<'dashboard' | 'mapping' | 'settings'>('dashboard');
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [isDeleting, setIsDeleting] = useState<InventoryItem | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isCacheLoaded, setIsCacheLoaded] = useState(false);
  const [skuMaster, setSkuMaster] = useState<SKUMaster[]>([]);
  const [racksMaster, setRacksMaster] = useState<RackMaster[]>([]);
  const [duplicateWarning, setDuplicateWarning] = useState<{
    show: boolean;
    existingItem?: InventoryItem;
    newData?: any;
    existingId?: string;
  }>({ show: false });
  const [duplicateRejected, setDuplicateRejected] = useState<{
    show: boolean;
    rackCode: string;
    sku: string;
    existingRack?: string;
    stageLabel?: string;
    reason?: 'same_rack' | 'different_rack';
  }>({ show: false, rackCode: '', sku: '' });

  // Preset Kemasan / Tipe Sub-Rak Populer
  const KEMASAN_PRESETS: { value: string; note?: string }[] = [
    { value: 'BOX' },
    { value: 'SLOP' },
    { value: 'SET' },
    { value: 'PACK' },
    { value: 'PCS' },
    { value: 'DRUM' },
    { value: 'BALL' },
    { value: 'IKAT' },
    { value: 'RENCENG' },
    { value: 'LUSIN' },
    { value: 'KARTON' },
    { value: 'BOX dan PCS' },
    { value: 'PACK dan PCS' },
    { value: 'DRUM dan PCS' },
    { value: '1 PCS', note: '(khusus pulpen jual 1pcs, 3pcs, 6pcs)' },
    { value: '3 PCS', note: '(khusus pulpen jual 1pcs, 3pcs, 6pcs)' },
    { value: '6 PCS', note: '(khusus pulpen jual 1pcs, 3pcs, 6pcs)' },
    { value: '1 BOX', note: '(khusus pulpen jual 1pcs, 3pcs, 6pcs)' }
  ];

  // Mapping Form State (ID, RAK, KEMASAN & SKU Wajib)
  const [mappingForm, setMappingForm] = useState({
    id: '',
    rak: '',
    kemasan: '',
    sku: ''
  });
  const [scannerMode, setScannerMode] = useState<'none' | 'search' | 'verify'>('none');
  const [verifyData, setVerifyData] = useState<{ sku: string, shelfId: string, isManual?: boolean } | null>(null);
  const [skuVerificationMaster, setSkuVerificationMaster] = useState<string[]>([]);
  const [manualVerifyForm, setManualVerifyForm] = useState({ sku: '', part1: '', part2: '', part3: '', part4: '', rackStatus: 'ASSIGNED' as 'ASSIGNED' | 'BARANG_BARU' | 'BELUM_ADA_RAK' });
  const [verifications, setVerifications] = useState<ScanVerification[]>([]);
  const [skuSearch, setSkuSearch] = useState('');
  const [isSkuPickerOpen, setIsSkuPickerOpen] = useState(false);
  const [skuPickerSearch, setSkuPickerSearch] = useState('');
  const [selectionMode, setSelectionMode] = useState<'id' | 'rak' | 'kemasan' | 'sku' | null>(null);
  const [skuSortOrder, setSkuSortOrder] = useState<'asc' | 'desc'>('asc');

  useEffect(() => {
    // Hanya buka otomatis di layar desktop (>= 768px). Di mobile tetap tertutup sampai user mengklik kolomnya
    if (activeTab === 'mapping' && !selectionMode && typeof window !== 'undefined' && window.innerWidth >= 768) {
      if (mappingMode === 'manual' && !mappingForm.id) setSelectionMode('id');
      else if (mappingMode === 'manual' && !mappingForm.rak) setSelectionMode('rak');
      else if (!mappingForm.sku) setSelectionMode('sku');
    }
  }, [activeTab, mappingMode]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (isSkuPickerOpen) {
        setIsSkuPickerOpen(false);
        setSkuPickerSearch('');
      } else if (previewHistorySession) {
        setPreviewHistorySession(null);
      } else if (showResetConfirmModal) {
        setShowResetConfirmModal(false);
      } else if (showAddPrintModal) {
        setShowAddPrintModal(false);
      } else if (editingDupDashboardItem) {
        setEditingDupDashboardItem(null);
      } else if (verifyData) {
        setVerifyData(null);
      } else if (selectionMode) {
        setSelectionMode(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  const handleSelectId = (item: string) => {
    setMappingForm(p => ({ ...p, id: item }));
    setIdSearch('');
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setSelectionMode(null);
    } else {
      setSelectionMode('rak');
    }
  };

  const handleSelectRak = (item: string) => {
    setMappingForm(p => ({ ...p, rak: item }));
    setRakSearch('');
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setSelectionMode(null);
    } else {
      if (!mappingForm.sku) setSelectionMode('sku');
      else if (!mappingForm.kemasan) setSelectionMode('kemasan');
      else setSelectionMode(null);
    }
  };

  const handleSelectKemasan = (item: string) => {
    setMappingForm(p => ({ ...p, kemasan: item }));
    setKemasanSearch('');
    setSelectionMode(null);
  };

  const handleSelectSku = (item: string) => {
    setMappingForm(p => ({ ...p, sku: item }));
    setSkuSearch('');
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setSelectionMode(null);
    } else {
      if (!mappingForm.kemasan) setSelectionMode('kemasan');
      else setSelectionMode(null);
    }
  };

  const [idSearch, setIdSearch] = useState('');
  const [rakSearch, setRakSearch] = useState('');
  const [kemasanSearch, setKemasanSearch] = useState('');
  const [idZoneFilter, setIdZoneFilter] = useState<'ALL' | 'A' | 'B' | 'C' | 'D' | 'E'>('ALL');
  const tabContainerRef = useRef<HTMLDivElement>(null);

  // 1. Initial Cache Load - Now using IndexedDB (no more quota issues)
  useEffect(() => {
    const loadCache = async () => {
      try {
        const [cachedSkus, cachedRacks, cachedInv, cachedInv2, cachedInv3, cachedInv4, cachedInv5] = await Promise.all([
          idbGet('vault_cache_sku'),
          idbGet('vault_cache_racks'),
          idbGet('vault_cache_inventory'),
          idbGet('vault_cache_inventory2'),
          idbGet('vault_cache_inventory3'),
          idbGet('vault_cache_inventory4'),
          idbGet('vault_cache_inventory5')
        ]);

        const skuLookup = new Map<string, string>();
        if (cachedSkus && Array.isArray(cachedSkus)) {
          setSkuMaster(cachedSkus);
          for (const s of cachedSkus) {
            if (s.skuCode && s.description) skuLookup.set(String(s.skuCode).trim(), String(s.description).trim());
          }
        }
        if (cachedRacks) setRacksMaster(cachedRacks);

        const sanitizeList = (list: any[]) => {
          if (!list || !Array.isArray(list)) return [];
          return list.map(item => {
            const raw = String(item.sku || '').trim();
            if (/^\d+$/.test(raw) && skuLookup.has(raw)) {
              return { ...item, sku: skuLookup.get(raw) };
            }
            return item;
          });
        };

        if (cachedInv) setInventory(sanitizeList(cachedInv));
        if (cachedInv2) setInventory2(sanitizeList(cachedInv2));
        if (cachedInv3) setInventory3(sanitizeList(cachedInv3));
        if (cachedInv4) setInventory4(sanitizeList(cachedInv4));
        if (cachedInv5) setInventory5(sanitizeList(cachedInv5));
      } catch (e) {
        console.error("Cache Load Error", e);
      } finally {
        setIsCacheLoaded(true);
      }
    };
    loadCache();
  }, []);

  // Data mentah per tabel tahap: Tahap 1 = inventory, Tahap 2 = inventory2, dst.
  const stageInventorySources = useMemo(() => ({
    inventory,
    inventory2,
    inventory3,
    inventory4,
    inventory5
  }), [inventory, inventory2, inventory3, inventory4, inventory5]);

  // Rak terpakai HANYA dari tabel tahap yang sedang aktif (target pemetaan).
  // Jadi rak yang sudah dipakai di Tahap 2 tidak lagi mengganggu penomoran di Tahap 1,
  // begitu juga sebaliknya. Nilai map = SKU pemilik slot untuk pesan peringatan.
  const mappedSlotsByPrefix = useMemo(
    () => buildMappedSlotIndex(stageInventorySources[activeMappingStage] || []),
    [stageInventorySources, activeMappingStage]
  );

  // Slot otomatis berikutnya: A1-01 -> A1-02 -> ... -> A1-3000 (berhenti, tidak lanjut ke A1-3001)
  const autoSlot = useMemo(() => {
    const pad = autoMappingConfig.pad || DEFAULT_AUTO_MAPPING.pad;
    const prefix = (autoPrefix || autoMappingConfig.prefix || DEFAULT_AUTO_MAPPING.prefix).toUpperCase();
    // Kolom teks boleh kosong: kosong = ikut default admin (tidak dipaksa menjadi 1)
    const readNumber = (raw: string, fallback: number) => {
      const text = String(raw ?? '').trim();
      if (text === '') return fallback;
      const num = Number(text);
      return Number.isFinite(num) ? Math.round(num) : fallback;
    };
    const requestedMax = Math.max(1, Math.min(99999, readNumber(autoMaxInput, autoMappingConfig.max || DEFAULT_AUTO_MAPPING.max)));
    // "Mulai dari" bebas angka berapa pun: kalau staf mulai di atas batas, batasnya ikut naik
    const startFrom = Math.max(1, Math.min(99999, readNumber(autoStartInput, autoMappingConfig.start || 1)));
    // Staf mengetik nomor sendiri -> nomor itu dipakai APA ADANYA (tidak digeser ke slot kosong).
    // Kolom "Mulai dari" kosong -> otomatis lompat ke slot kosong pertama.
    const isPinnedStart = String(autoStartInput ?? '').trim() !== '';
    const max = Math.max(requestedMax, startFrom);
    const buildCode = (num: number) => `${prefix}-${formatAutoRackNumber(num, pad)}`;
    const usedNumbers = mappedSlotsByPrefix.get(prefix) ?? new Map<number, string>();

    let usedCount = 0;
    usedNumbers.forEach((_sku, num) => {
      if (num >= 1 && num <= max) usedCount += 1;
    });

    const findFreeFrom = (from: number, until: number) => {
      const start = Math.max(1, from);
      for (let num = start; num <= until; num++) {
        if (!usedNumbers.has(num)) return num;
      }
      return null;
    };
    const findFreeBefore = (before: number) => {
      for (let num = before - 1; num >= 1; num--) {
        if (!usedNumbers.has(num)) return num;
      }
      for (let num = max; num > before; num--) {
        if (!usedNumbers.has(num)) return num;
      }
      return null;
    };

    const firstFreeAnywhere = findFreeFrom(1, max);
    const nextNumber: number | null = isPinnedStart ? startFrom : findFreeFrom(startFrom, max);
    const nextIsUsed = nextNumber !== null && usedNumbers.has(nextNumber);
    // Tombol "Lewati": slot kosong setelah nomor sekarang (kalau sudah mentok, cari di bawahnya)
    const skipTo = nextNumber !== null
      ? (findFreeFrom(nextNumber + 1, max) ?? findFreeBefore(nextNumber))
      : null;
    // Tombol "Mundur": slot kosong sebelum nomor sekarang
    const backTo = nextNumber !== null ? findFreeBefore(nextNumber) : null;

    return {
      prefix,
      pad,
      max,
      startFrom,
      isPinnedStart,
      usedCount,
      nextNumber,
      nextCode: nextNumber !== null ? buildCode(nextNumber) : '',
      nextIsUsed,
      nextSku: nextNumber !== null ? (usedNumbers.get(nextNumber) || '') : '',
      skipTo,
      backTo,
      isFull: firstFreeAnywhere === null,
      buildCode
    };
  }, [autoPrefix, autoMaxInput, autoStartInput, autoMappingConfig, mappedSlotsByPrefix]);

  // Saran prefix lanjutan saat rak penuh: A1 -> A2
  const suggestedNextPrefix = useMemo(() => {
    const match = autoSlot.prefix.match(/^(.*?)(\d+)$/);
    if (!match) return autoSlot.prefix;
    return `${match[1]}${Number(match[2]) + 1}`;
  }, [autoSlot.prefix]);

  // Mode otomatis: kolom ID & Rak selalu mengikuti slot berikutnya
  useEffect(() => {
    if (mappingMode !== 'auto') return;
    if (!autoSlot.nextCode) {
      // Semua slot prefix ini penuh: kosongkan agar staf memilih prefix lain
      setMappingForm(prev => (prev.id === '' && prev.rak === '' ? prev : { ...prev, id: '', rak: '' }));
      return;
    }
    const separator = autoSlot.nextCode.lastIndexOf('-');
    const idPart = autoSlot.nextCode.slice(0, separator);
    const rakPart = autoSlot.nextCode.slice(separator + 1);
    setMappingForm(prev => (prev.id === idPart && prev.rak === rakPart ? prev : { ...prev, id: idPart, rak: rakPart }));
  }, [mappingMode, autoSlot.nextCode]);

  const isAutoMapping = mappingMode === 'auto';

  // Kolom ID: Zona A, B, C, D, E (masing-masing 1 s/d 2000 = total 10.000 ID)
  const availableIds = useMemo(() => {
    const list: string[] = [];
    const zones = ['A', 'B', 'C', 'D', 'E'];
    for (const zone of zones) {
      for (let i = 1; i <= 2000; i++) {
        list.push(`${zone}${i}`);
      }
    }
    return list;
  }, []);

  // Kolom Rak: Khusus 01 s/d 6000
  const availableRaks = useMemo(() => {
    const list: string[] = [];
    for (let i = 1; i <= 6000; i++) {
      list.push(i < 10 ? `0${i}` : `${i}`);
    }
    return list;
  }, []);

  const filteredAvailableIds = useMemo(() => {
    let list = availableIds;
    if (idZoneFilter !== 'ALL') {
      list = list.filter(i => i.startsWith(idZoneFilter));
    }
    if (idSearch.trim()) {
      const q = idSearch.toLowerCase().trim();
      list = list.filter(i => i.toLowerCase().includes(q));
    }
    return list;
  }, [availableIds, idZoneFilter, idSearch]);

  const filteredAvailableRaks = useMemo(() => {
    return availableRaks.filter(r => r.toLowerCase().includes(rakSearch.toLowerCase()));
  }, [availableRaks, rakSearch]);

  const filteredKemasanPresets = useMemo(() => {
    const q = kemasanSearch.toLowerCase().trim();
    if (!q) return KEMASAN_PRESETS;
    return KEMASAN_PRESETS.filter(k =>
      k.value.toLowerCase().includes(q) || (k.note && k.note.toLowerCase().includes(q))
    );
  }, [kemasanSearch]);

  const computedRackCode = useMemo(() => {
    if (!mappingForm.id && !mappingForm.rak) return '';
    const base = [mappingForm.id, mappingForm.rak].filter(Boolean).join('-');
    if (mappingForm.kemasan.trim()) {
      return `${base}-${mappingForm.kemasan.trim()}`.toUpperCase();
    }
    return base.toUpperCase();
  }, [mappingForm.id, mappingForm.rak, mappingForm.kemasan]);

  // Color helper untuk ID badges sesuai Zona (A, B, C, D, E)
  const getIdZoneStyle = (item: string, isSelected: boolean) => {
    if (isSelected) return 'bg-blue-600 text-white border-blue-600 shadow-md';
    if (item.startsWith('A')) return 'bg-blue-50/60 hover:bg-blue-100 text-blue-900 border-blue-200';
    if (item.startsWith('B')) return 'bg-indigo-50/60 hover:bg-indigo-100 text-indigo-900 border-indigo-200';
    if (item.startsWith('C')) return 'bg-emerald-50/60 hover:bg-emerald-100 text-emerald-900 border-emerald-200';
    if (item.startsWith('D')) return 'bg-amber-50/60 hover:bg-amber-100 text-amber-900 border-amber-200';
    if (item.startsWith('E')) return 'bg-purple-50/60 hover:bg-purple-100 text-purple-900 border-purple-200';
    return 'bg-slate-50 hover:bg-slate-100 text-slate-800 border-slate-200';
  };

  const skuMapRef = useRef<Map<string, string>>(new Map());
  useEffect(() => {
    const map = new Map<string, string>();
    for (const s of skuMaster) {
      if (s.skuCode && s.description) {
        map.set(String(s.skuCode).trim(), String(s.description).trim());
      }
    }
    skuMapRef.current = map;
  }, [skuMaster]);

  // Helper untuk menampilkan SKU yang valid (jika tersimpan angka ID, kembalikan nama SKU asli dari Master)
  const resolveSku = (sku: string) => {
    if (!sku) return '-';
    const trimmed = String(sku).trim();
    if (/^\d+$/.test(trimmed)) {
      const fromMap = skuMapRef.current.get(trimmed);
      if (fromMap) return fromMap;
      const match = skuMaster.find(s => s.skuCode === trimmed);
      if (match?.description) return match.description;
    }
    return trimmed;
  };

  // isAdmin helper: Hanya akun yang terdaftar di ADMIN_EMAILS yang mendapatkan akses panel admin
  const isAdmin = useMemo(() => {
    if (!user?.email) return false;
    const userEmail = user.email.trim().toLowerCase();
    return ADMIN_EMAILS.some(adminEmail => adminEmail.trim().toLowerCase() === userEmail);
  }, [user]);

  // Toast helper
  const addToast = (message: string, type: 'success' | 'error' | 'info' = 'info') => {
    const id = Date.now().toString();
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 3000);
  };

  // Tahap pemetaan aktif: ref menyimpan nilai terbaru agar scan masuk tidak pernah memakai tabel yang salah
  const activeStageRef = useRef<MappingStage>('inventory');
  const [realtimeStatus, setRealtimeStatus] = useState<'connecting' | 'live' | 'offline'>('connecting');

  const applyRemoteMappingStage = (nextStage: MappingStage, announce = true) => {
    if (activeStageRef.current === nextStage) return;
    activeStageRef.current = nextStage;
    setActiveMappingStage(nextStage);
    if (announce) addToast(`Admin mengubah target pemetaan ke ${getStageLabel(nextStage)}`, 'info');
  };

  // Auto-scroll logic to highlight the active Tahap
  useEffect(() => {
    const performScroll = () => {
      if (activeTab === 'dashboard' && tabContainerRef.current) {
        // Find the active button by its data-active attribute
        const activeBtn = tabContainerRef.current.querySelector('[data-active="true"]');
        if (activeBtn) {
          activeBtn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
        } else if (dashboardView === 'inventory5') {
          // Absolute fallback for Tahap 5
          tabContainerRef.current.scrollTo({ left: 9999, behavior: 'smooth' });
        }
      }
    };

    // Run immediately and again after a short delay for mobile rendering stability
    performScroll();
    const timeout = setTimeout(performScroll, 500);
    return () => clearTimeout(timeout);
  }, [activeTab, dashboardView, inventory5.length]);

  // --- Auth & Data Listeners ---
  useEffect(() => {
    // Hidden Dev Mode trigger
    let keyBuffer = '';
    const handleKeyDown = (e: KeyboardEvent) => {
      keyBuffer += e.key.toLowerCase();
      if (keyBuffer.length > 7) keyBuffer = keyBuffer.slice(1);
      if (keyBuffer === 'devmode') {
        localStorage.setItem('vault_is_dev', 'true');
        setUser({
          uid: 'dev-user',
          email: 'jgilbeth92@gmail.com',
          displayName: 'Developer Mode',
          photoURL: 'https://api.dicebear.com/7.x/avataaars/svg?seed=dev'
        });
        addToast('Developer Mode Activated.', 'success');
        keyBuffer = '';
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    // 1. Initial Session Check
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) {
        setUser({
          uid: session.user.id,
          email: session.user.email,
          displayName: session.user.user_metadata.full_name,
          photoURL: session.user.user_metadata.avatar_url
        });
      } else if (localStorage.getItem('vault_is_dev') === 'true') {
        // Auto-restore Dev Mode
        setUser({
          uid: 'dev-user',
          email: 'jgilbeth92@gmail.com',
          displayName: 'Developer Mode',
          photoURL: 'https://api.dicebear.com/7.x/avataaars/svg?seed=dev'
        });
      }
      setIsAuthReady(true);
    });

    // 2. Auth State Change Listener
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (localStorage.getItem('vault_is_dev') === 'true') return; // Don't override dev mode

      if (session) {
        setUser({
          uid: session.user.id,
          email: session.user.email,
          displayName: session.user.user_metadata.full_name,
          photoURL: session.user.user_metadata.avatar_url
        });
      } else {
        setUser(null);
      }
      setIsAuthReady(true);
    });
    return () => {
      subscription.unsubscribe();
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // Helper to fetch ALL rows with pagination beyond Supabase 1000 limit
  const fetchAllData = async (tableName: string, orderCol?: string) => {
    try {
      const { count, error: countErr } = await supabase
        .from(tableName)
        .select('*', { count: 'exact', head: true });

      if (countErr || count === null || count === 0) {
        const { data, error } = await supabase.from(tableName).select('*').limit(1000);
        return error ? [] : data || [];
      }

      const results: any[] = [];
      const limit = 1000;
      const totalChunks = Math.ceil(count / limit);

      for (let i = 0; i < totalChunks; i += 5) {
        const promises = [];
        for (let j = 0; j < 5 && i + j < totalChunks; j++) {
          const chunkIndex = i + j;
          let query = supabase
            .from(tableName)
            .select('*')
            .range(chunkIndex * limit, chunkIndex * limit + limit - 1);
          if (orderCol) {
            query = query.order(orderCol, { ascending: true });
          }
          promises.push(query);
        }

        const chunkResponses = await Promise.all(promises);
        for (const res of chunkResponses) {
          if (res.error) throw res.error;
          if (res.data) results.push(...res.data);
        }
        if (totalChunks > 5) await new Promise(r => setTimeout(r, 50));
      }
      return results;
    } catch (err: any) {
      console.error(`Gagal sinkronisasi data ${tableName}:`, err);
      const { data } = await supabase.from(tableName).select('*').limit(1000);
      return data || [];
    }
  };

  // Fetch Data with Live Sync & Cache Update
  const fetchData = async (forceRefreshConfig = { racks: false, skus: false, inventory: false }) => {
    if (!user) return;
    setIsSyncing(true);

    try {
      // 0. Always sync App Settings & Master Inventory
      try {
        const { data: settingsData } = await supabase.from('app_settings').select('settings').eq('id', 'stage_visibility').order('id').maybeSingle();
        if (settingsData?.settings) {
          const finalSettings = { ...settingsData.settings };
          if (finalSettings.all_master === undefined) finalSettings.all_master = true;
          if (finalSettings.verifications === undefined) finalSettings.verifications = true;
          setStageSettings(finalSettings);
        }

        // Catatan: laporan Duplikat SKU di dasbor operator kini mengikuti TAHAP AKTIF,
        // bukan lagi daftar tahap dari app_settings.duplicate_sku_config (config itu
        // tetap dipakai di Admin Panel untuk pemantauan lintas tahap).

        const { data: mappingStageData } = await supabase.from('app_settings').select('settings').eq('id', 'active_mapping_stage').maybeSingle();
        const savedMappingStage = mappingStageData?.settings?.stage;
        if (savedMappingStage && MAPPING_STAGES.includes(savedMappingStage)) {
          applyRemoteMappingStage(savedMappingStage as MappingStage, false);
        }

        const { data: mappingModeData } = await supabase.from('app_settings').select('settings').eq('id', 'mapping_mode').maybeSingle();
        if (mappingModeData?.settings) {
          const modeSettings: any = mappingModeData.settings;
          setMappingMode(modeSettings.mode === 'auto' ? 'auto' : 'manual');
          setAutoMappingConfig(normalizeAutoMapping(modeSettings.auto));
        }
      } catch (err) {
        console.error("Gagal load setting", err);
      }

      try {
        let allMasterData: any[] = [];
        let page = 0;
        let hasMore = true;

        while (hasMore) {
          const { data, error } = await supabase
            .from('sku_all_master_new')
            .select('*')
            .order('created_at', { ascending: false })
            .range(page * 1000, (page + 1) * 1000 - 1);

          if (error) {
            console.error("Gagal load master data:", error);
            break;
          }

          if (data && data.length > 0) {
            allMasterData = [...allMasterData, ...data];
            if (data.length < 1000) {
              hasMore = false;
            } else {
              page++;
            }
          } else {
            hasMore = false;
          }
        }

        if (allMasterData.length > 0) {
          setAllInventoryMaster(allMasterData.map(m => ({ id: m.id, shelfId: m.shelf_id, sku: m.sku })));
        } else {
          setAllInventoryMaster([]);
        }
      } catch (err: any) {
        console.error("Gagal load master data", err);
      }

      // 1. Sync All Inventory Stages Live (All rows fetched beyond 1000 limit)
      const [invData, inv2Data, inv3Data, inv4Data, inv5Data, skuData, rackData, verifData, skuVerifData] = await Promise.all([
        fetchAllData('inventory', 'created_at'),
        fetchAllData('inventory2', 'created_at'),
        fetchAllData('inventory3', 'created_at'),
        fetchAllData('inventory4', 'created_at'),
        fetchAllData('inventory5', 'created_at'),
        fetchAllData('sku_master', 'sku_code'),
        fetchAllData('racks_master', 'rack_code'),
        fetchAllData('scan_verifications', 'scanned_at'),
        fetchAllData('sku_verification_master', 'sku')
      ]);

      // Build instant SKU lookup map to resolve numeric IDs into SKU names
      const skuMap = new Map<string, string>();
      for (const s of skuData) {
        if (s.sku_code && s.description) {
          skuMap.set(String(s.sku_code).trim(), String(s.description).trim());
        }
      }

      const getRealSku = (rawSku: string) => {
        if (!rawSku) return '-';
        const trimmed = String(rawSku).trim();
        if (/^\d+$/.test(trimmed)) {
          return skuMap.get(trimmed) || trimmed;
        }
        return trimmed;
      };

      // Tahap 1
      const formattedInv = invData.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()).map(item => ({
        id: item.id,
        shelfId: item.shelf_id,
        sku: getRealSku(item.sku),
        qty: item.qty,
        userEmail: item.user_email,
        timestamp: item.created_at,
        editHistory: item.edit_history || []
      }));
      setInventory(formattedInv);
      await idbSet('vault_cache_inventory', formattedInv);

      // Tahap 2
      const formattedInv2 = inv2Data.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()).map(item => ({
        id: item.id,
        shelfId: item.shelf_id,
        sku: getRealSku(item.sku),
        qty: item.qty,
        userEmail: item.user_email,
        timestamp: item.created_at,
        editHistory: item.edit_history || []
      }));
      setInventory2(formattedInv2);
      await idbSet('vault_cache_inventory2', formattedInv2);

      // Tahap 3
      const formattedInv3 = inv3Data.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()).map(item => ({
        id: item.id,
        shelfId: item.shelf_id,
        sku: getRealSku(item.sku),
        qty: item.qty,
        userEmail: item.user_email,
        timestamp: item.created_at,
        editHistory: item.edit_history || []
      }));
      setInventory3(formattedInv3);
      await idbSet('vault_cache_inventory3', formattedInv3);

      // Tahap 4
      const formattedInv4 = inv4Data.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()).map(item => ({
        id: item.id,
        shelfId: item.shelf_id,
        sku: getRealSku(item.sku),
        qty: item.qty,
        userEmail: item.user_email,
        timestamp: item.created_at,
        editHistory: item.edit_history || []
      }));
      setInventory4(formattedInv4);
      await idbSet('vault_cache_inventory4', formattedInv4);

      // Tahap 5
      const formattedInv5 = inv5Data.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()).map(item => ({
        id: item.id,
        shelfId: item.shelf_id,
        sku: getRealSku(item.sku),
        qty: item.qty,
        userEmail: item.user_email,
        timestamp: item.created_at,
        editHistory: item.edit_history || []
      }));
      setInventory5(formattedInv5);
      await idbSet('vault_cache_inventory5', formattedInv5);

      // 2. SKU Master
      const formattedSku = skuData.map(s => ({
        skuCode: s.sku_code,
        description: s.description
      }));
      setSkuMaster(formattedSku);
      await idbSet('vault_cache_sku', formattedSku);

      // 3. Rack Master (2 Kolom: ID & RAK)
      const formattedRacks = rackData.map(r => ({
        rackCode: r.rack_code || `${r.area || r.id || ''}-${r.column || r.rak || ''}`,
        id: r.id || r.area || (r.rack_code ? r.rack_code.split('-')[0] : ''),
        rak: r.rak || r.column || (r.rack_code && r.rack_code.includes('-') ? r.rack_code.split('-').slice(1).join('-') : '')
      }));

      const naturalSortKey = (s: string) => {
        let norm = String(s).trim().toUpperCase();
        return norm.split(/([0-9]+)/).map(text => {
          const parsed = parseInt(text, 10);
          return isNaN(parsed) ? text : parsed;
        });
      };

      formattedRacks.sort((a, b) => {
        const keyA = naturalSortKey(a.rackCode);
        const keyB = naturalSortKey(b.rackCode);
        for (let i = 0; i < Math.max(keyA.length, keyB.length); i++) {
          if (keyA[i] === undefined) return -1;
          if (keyB[i] === undefined) return 1;
          if (keyA[i] < keyB[i]) return -1;
          if (keyA[i] > keyB[i]) return 1;
        }
        return 0;
      });

      setRacksMaster(formattedRacks);
      await idbSet('vault_cache_racks', formattedRacks);

      // 4. Verifications
      setVerifications(verifData.map(v => ({
        id: v.id,
        sku: v.sku,
        shelf_id: v.shelf_id,
        user_email: v.user_email,
        scanned_at: v.scanned_at
      })));

      // 5. SKU Verification Master
      if (skuVerifData && skuVerifData.length > 0) {
        setSkuVerificationMaster(skuVerifData.map(s => s.sku));
      }

      // 6. Print Queue & History
      try {
        const { data: pqData } = await supabase.from('print_queue').select('*').order('created_at', { ascending: false });
        if (pqData) setPrintQueue(pqData);
        const { data: phData } = await supabase.from('print_history').select('*').order('created_at', { ascending: false }).limit(50);
        if (phData) setPrintHistory(phData);
      } catch (printErr) {
        console.error("Gagal load print queue / history:", printErr);
      }
    } catch (err: any) {
      console.error('Fetch error:', err);
    } finally {
      setIsSyncing(false);
    }
  };

  const syncInventoryOnly = async () => {
    console.log("Realtime event detected, syncing all inventory stages...");
    try {
      const [inv1Data, inv2Data, inv3Data, inv4Data, inv5Data, verifData] = await Promise.all([
        fetchAllData('inventory', 'created_at'),
        fetchAllData('inventory2', 'created_at'),
        fetchAllData('inventory3', 'created_at'),
        fetchAllData('inventory4', 'created_at'),
        fetchAllData('inventory5', 'created_at'),
        fetchAllData('scan_verifications', 'scanned_at')
      ]);

      const getRealSkuSync = (rawSku: string) => {
        if (!rawSku) return '-';
        const trimmed = String(rawSku).trim();
        if (/^\d+$/.test(trimmed)) {
          return skuMapRef.current.get(trimmed) || skuMaster.find(s => s.skuCode === trimmed)?.description || trimmed;
        }
        return trimmed;
      };

      const autoCorrectNumericRows = async (table: string, rows: any[]) => {
        if (!rows || !Array.isArray(rows)) return;
        const numeric = rows.filter(r => /^\d+$/.test(String(r.sku || '').trim()));
        for (const r of numeric) {
          const trimmed = String(r.sku).trim();
          const realName = skuMapRef.current.get(trimmed) || skuMaster.find(s => s.skuCode === trimmed)?.description;
          if (realName) {
            try {
              await supabase.from(table).update({ sku: realName }).eq('id', r.id);
            } catch (err) {
              console.error(`Auto-heal ${table} error:`, err);
            }
          }
        }
      };

      if (verifData) {
        setVerifications(verifData.map(v => ({
          id: v.id,
          sku: getRealSkuSync(v.sku),
          shelf_id: v.shelf_id,
          user_email: v.user_email,
          scanned_at: v.scanned_at
        })));
      }

      if (inv1Data) {
        const formatted = inv1Data.map(item => ({
          id: item.id,
          shelfId: item.shelf_id,
          sku: getRealSkuSync(item.sku),
          qty: item.qty,
          userEmail: item.user_email,
          timestamp: item.created_at
        }));
        setInventory(formatted);
        await idbSet('vault_cache_inventory', formatted);
        autoCorrectNumericRows('inventory', inv1Data);
      }

      if (inv2Data) {
        const formatted2 = inv2Data.map(item => ({
          id: item.id,
          shelfId: item.shelf_id,
          sku: getRealSkuSync(item.sku),
          qty: item.qty,
          userEmail: item.user_email,
          timestamp: item.created_at
        }));
        setInventory2(formatted2);
        await idbSet('vault_cache_inventory2', formatted2);
        autoCorrectNumericRows('inventory2', inv2Data);
      }

      if (inv3Data) {
        const formatted3 = inv3Data.map(item => ({
          id: item.id,
          shelfId: item.shelf_id,
          sku: getRealSkuSync(item.sku),
          qty: item.qty,
          userEmail: item.user_email,
          timestamp: item.created_at
        }));
        setInventory3(formatted3);
        await idbSet('vault_cache_inventory3', formatted3);
        autoCorrectNumericRows('inventory3', inv3Data);
      }

      if (inv4Data) {
        const formatted4 = inv4Data.map(item => ({
          id: item.id,
          shelfId: item.shelf_id,
          sku: getRealSkuSync(item.sku),
          qty: item.qty,
          userEmail: item.user_email,
          timestamp: item.created_at
        }));
        setInventory4(formatted4);
        await idbSet('vault_cache_inventory4', formatted4);
        autoCorrectNumericRows('inventory4', inv4Data);
      }

      if (inv5Data) {
        const formatted5 = inv5Data.map(item => ({
          id: item.id,
          shelfId: item.shelf_id,
          sku: getRealSkuSync(item.sku),
          qty: item.qty,
          userEmail: item.user_email,
          timestamp: item.created_at
        }));
        setInventory5(formatted5);
        await idbSet('vault_cache_inventory5', formatted5);
        autoCorrectNumericRows('inventory5', inv5Data);
      }
    } catch (e) {
      console.error("Realtime sync failed", e);
    }
  };

  // Effects removed since we now derive columns/levels instantly from racksMaster in memory
  // No longer generating massive overhead API requests when typing.
  // 2. Data Fetching Effect - Only runs once cache is ready
  useEffect(() => {
    if (isCacheLoaded && user?.uid) {
      fetchData();
    }

    let fetchTimeout: ReturnType<typeof setTimeout>;
    const debouncedFetchData = () => {
      clearTimeout(fetchTimeout);
      fetchTimeout = setTimeout(() => fetchData(), 2000);
    };

    let syncTimeout: ReturnType<typeof setTimeout>;
    const debouncedSyncInventory = () => {
      clearTimeout(syncTimeout);
      syncTimeout = setTimeout(() => syncInventoryOnly(), 2000);
    };

    // Perubahan tahap aktif langsung diterapkan tanpa menunggu refetch penuh
    const handleAppSettingsChange = (payload: any) => {
      if (payload?.new?.id === 'active_mapping_stage') {
        const nextStage = payload?.new?.settings?.stage;
        if (nextStage && MAPPING_STAGES.includes(nextStage)) {
          applyRemoteMappingStage(nextStage as MappingStage, true);
        }
        return;
      }
      if (payload?.new?.id === 'mapping_mode') {
        const modeSettings: any = payload?.new?.settings || {};
        const nextMode: MappingMode = modeSettings.mode === 'auto' ? 'auto' : 'manual';
        if (mappingModeRef.current !== nextMode) {
          addToast(
            nextMode === 'auto'
              ? 'Admin mengaktifkan pemetaan otomatis (ID & Rak bergulir)'
              : 'Admin mengembalikan pemetaan ke mode manual',
            'info'
          );
        }
        setMappingMode(nextMode);
        setAutoMappingConfig(normalizeAutoMapping(modeSettings.auto));
        return;
      }
      debouncedFetchData();
    };

    // Realtime persistence
    const invChannel = supabase
      .channel('db-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'app_settings' }, handleAppSettingsChange)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'sku_all_master_new' }, debouncedFetchData)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'sku_master' }, debouncedFetchData)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'racks_master' }, debouncedFetchData)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'sku_verification_master' }, debouncedFetchData)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'inventory' }, debouncedSyncInventory)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'inventory2' }, debouncedSyncInventory)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'inventory3' }, debouncedSyncInventory)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'inventory4' }, debouncedSyncInventory)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'inventory5' }, debouncedSyncInventory)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'scan_verifications' }, debouncedSyncInventory)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'print_queue' }, () => fetchPrintQueue())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'print_history' }, () => fetchPrintHistory())
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') setRealtimeStatus('live');
        else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') setRealtimeStatus('offline');
        else setRealtimeStatus('connecting');
      });

    return () => {
      clearTimeout(fetchTimeout);
      clearTimeout(syncTimeout);
      supabase.removeChannel(invChannel);
    };
  }, [user?.uid, isCacheLoaded]);

  // Jaring pengaman: saat realtime terputus, tahap aktif tetap dicek tiap 45 detik
  useEffect(() => {
    if (!user?.uid || realtimeStatus === 'live') return;

    let isCancelled = false;
    const pullRemoteSettings = async () => {
      try {
        const [stageRes, modeRes] = await Promise.all([
          supabase.from('app_settings').select('settings').eq('id', 'active_mapping_stage').maybeSingle(),
          supabase.from('app_settings').select('settings').eq('id', 'mapping_mode').maybeSingle()
        ]);
        if (isCancelled) return;

        const nextStage = stageRes.data?.settings?.stage;
        if (nextStage && MAPPING_STAGES.includes(nextStage)) {
          applyRemoteMappingStage(nextStage as MappingStage, true);
        }

        if (modeRes.data?.settings) {
          const modeSettings: any = modeRes.data.settings;
          const nextMode: MappingMode = modeSettings.mode === 'auto' ? 'auto' : 'manual';
          if (mappingModeRef.current !== nextMode) {
            addToast(
              nextMode === 'auto'
                ? 'Mode pemetaan otomatis (ID & Rak) aktif'
                : 'Mode pemetaan manual aktif',
              'info'
            );
          }
          setMappingMode(nextMode);
          setAutoMappingConfig(normalizeAutoMapping(modeSettings.auto));
        }
      } catch (err) {
        console.error('Gagal menyinkronkan pengaturan pemetaan', err);
      }
    };

    const pollTimer = setInterval(pullRemoteSettings, 45000);
    return () => {
      isCancelled = true;
      clearInterval(pollTimer);
    };
  }, [user?.uid, realtimeStatus]);

  const handleLogin = async () => {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin
      }
    });
    if (error) addToast('Login gagal: ' + error.message, 'error');
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    localStorage.removeItem('vault_is_dev');
    setUser(null);
    addToast('Berhasil keluar.', 'info');
    setActiveTab('dashboard');
  };

  const logActivity = async (action: string, table: string, recordId: string, oldData: any, newData: any) => {
    try {
      await supabase.from('activity_logs').insert({
        user_email: user?.email || 'unknown',
        action_type: action,
        table_name: table,
        record_id: recordId,
        old_data: oldData,
        new_data: newData
      });
    } catch (e) {
      console.error('Logging failed:', e);
    }
  };

  const handleSaveMapping = async (e: React.FormEvent) => {
    e.preventDefault();

    // Mode otomatis: ID & Rak terisi sendiri (bergulir), staf hanya memilih Kemasan & SKU
    if (mappingMode === 'auto') {
      if (autoSlot.isFull) {
        addToast(
          `Rak ${autoSlot.prefix} sudah penuh (maks ${autoSlot.max} slot). Ganti prefix ke ${suggestedNextPrefix} untuk melanjutkan.`,
          'error'
        );
        return;
      }
      if (autoSlot.nextIsUsed) {
        addToast(
          `Rak ${autoSlot.nextCode} sudah terpakai${autoSlot.nextSku ? ` oleh SKU ${autoSlot.nextSku}` : ''}. Tekan Lewati atau ganti angka Mulai dari.`,
          'error'
        );
        return;
      }
      if (!mappingForm.id.trim() || !mappingForm.rak.trim()) {
        addToast('Slot rak otomatis belum siap. Pilih prefix atau nomor mulai lain di panel otomatis.', 'error');
        return;
      }
      if (!mappingForm.kemasan.trim() || !mappingForm.sku.trim()) {
        addToast('Mode otomatis: ID & Rak sudah terisi, tinggal pilih Kemasan dan SKU.', 'error');
        return;
      }
    } else if (!mappingForm.id.trim() || !mappingForm.rak.trim() || !mappingForm.kemasan.trim() || !mappingForm.sku.trim()) {
      addToast('Harap isi Kolom ID, Kolom Rak, Kemasan, dan pilih SKU.', 'error');
      return;
    }

    try {
      const kemasanClean = mappingForm.kemasan.trim().toUpperCase();
      const rackCode = kemasanClean
        ? `${mappingForm.id.trim()}-${mappingForm.rak.trim()}-${kemasanClean}`.toUpperCase()
        : `${mappingForm.id.trim()}-${mappingForm.rak.trim()}`.toUpperCase();

      const resolvedSku = resolveSku(mappingForm.sku).trim();

      // ATURAN VALIDASI DUPLIKASI GUDANG:
      // 1. Jika Rak sama & SKU sama: GAGAL & DITOLAK.
      // 2. Jika SKU sama & Rak beda: JUGA GAGAL & DITOLAK (1 SKU hanya boleh terdaftar pada 1 Rak).

      // Verifikasi 0: Ambil ulang tahap aktif dari database agar perubahan admin terbaru tidak terlewat
      try {
        const { data: liveStageData } = await supabase
          .from('app_settings')
          .select('settings')
          .eq('id', 'active_mapping_stage')
          .maybeSingle();
        const liveStage = liveStageData?.settings?.stage;
        if (liveStage && MAPPING_STAGES.includes(liveStage)) {
          applyRemoteMappingStage(liveStage as MappingStage, false);
        }
      } catch (stageErr) {
        console.error('Gagal memverifikasi tahap aktif:', stageErr);
      }

      // Verifikasi 1: Cek di memori lokal — HANYA tabel tahap yang sedang aktif.
      // Data tahap lain (mis. Tahap 1 = tabel inventory) punya tabelnya sendiri,
      // jadi tidak boleh memblokir pemetaan di Tahap 2 (tabel inventory2) dan seterusnya.
      const targetTable = activeStageRef.current;
      const targetStageLabel = getStageLabel(targetTable);
      const stagesToCheck = [targetTable];
      const stageSourcesMap: Record<string, { items: InventoryItem[]; label: string }> = {
        inventory: { items: inventory, label: 'Tahap 1' },
        inventory2: { items: inventory2, label: 'Tahap 2' },
        inventory3: { items: inventory3, label: 'Tahap 3' },
        inventory4: { items: inventory4, label: 'Tahap 4' },
        inventory5: { items: inventory5, label: 'Tahap 5' },
      };

      const localPool: { shelfId: string; sku: string; stageLabel: string }[] = [];
      for (const stageKey of stagesToCheck) {
        const src = stageSourcesMap[stageKey];
        if (src) {
          src.items.forEach(i => localPool.push({ shelfId: i.shelfId, sku: i.sku, stageLabel: src.label }));
        }
      }

      const existingInLocal = localPool.find(item =>
        resolveSku(item.sku || '').trim().toLowerCase() === resolvedSku.toLowerCase()
      );

      // Verifikasi 2: Cek langsung di database Supabase pada tabel tahap aktif saja
      // (sinkronisasi multi-operator, tanpa mencampur data tahap lain)
      let existingInDb: { shelf_id: string; sku: string } | null = null;
      try {
        const dbResults = await Promise.all(
          stagesToCheck.map(async (tbl) => {
            const { data: dbRows, error: dbErr } = await supabase
              .from(tbl)
              .select('id, shelf_id, sku')
              .ilike('sku', resolvedSku);
            if (dbErr || !dbRows) return null;
            return dbRows.find(row =>
              resolveSku(row.sku || '').trim().toLowerCase() === resolvedSku.toLowerCase()
            ) || null;
          })
        );
        existingInDb = dbResults.find(Boolean) || null;
      } catch (checkErr) {
        console.error('Error saat verifikasi duplikat di Supabase:', checkErr);
      }

      const existingMatch = existingInLocal
        ? { shelf_id: existingInLocal.shelfId, sku: existingInLocal.sku }
        : existingInDb;

      if (existingMatch) {
        const existingShelf = (existingMatch.shelf_id || '').trim().toUpperCase();
        const isSameRack = existingShelf === rackCode.toUpperCase();

        setDuplicateRejected({
          show: true,
          rackCode,
          sku: resolvedSku,
          existingRack: existingShelf,
          stageLabel: targetStageLabel,
          reason: isSameRack ? 'same_rack' : 'different_rack'
        });

        if (isSameRack) {
          addToast(`Ditolak: di ${targetStageLabel}, rak ${rackCode} dengan SKU ini sudah terdaftar!`, 'error');
        } else {
          addToast(`Ditolak: di ${targetStageLabel}, SKU ini sudah terdaftar di rak lain (${existingShelf})!`, 'error');
        }
        return; // STOP! JANGAN simpan ke Supabase!
      }

      // Mode otomatis: pastikan slot rak belum dipakai operator lain (cek langsung ke database)
      if (mappingMode === 'auto') {
        const slotCode = `${mappingForm.id.trim()}-${mappingForm.rak.trim()}`.toUpperCase();
        try {
          const { data: rackRows } = await supabase
            .from(targetTable)
            .select('shelf_id')
            .ilike('shelf_id', `${slotCode}%`);
          const rackTaken = (rackRows || []).some(row => {
            const parts = String(row.shelf_id || '').toUpperCase().split('-');
            return parts.length >= 2 && `${parts[0]}-${parts[1]}` === slotCode;
          });
          if (rackTaken) {
            await syncInventoryOnly();
            const takenNumber = parseInt(mappingForm.rak.trim(), 10);
            if (String(autoStartInput ?? '').trim() !== '' && Number.isFinite(takenNumber)) {
              applyAutoStart(takenNumber + 1);
              addToast(
                `Rak ${slotCode} baru saja dipakai operator lain. Nomor Mulai dari digeser ke ${takenNumber + 1}.`,
                'info'
              );
            } else {
              addToast(`Rak ${slotCode} baru saja dipakai operator lain. Slot digeser otomatis.`, 'info');
            }
            return;
          }
        } catch (rackErr) {
          console.error('Gagal verifikasi slot rak otomatis:', rackErr);
        }
      }

      // Save to active target stage table (e.g. inventory2 / Tahap 2)
      const newData = {
        shelf_id: rackCode,
        sku: resolvedSku,
        qty: 1,
        user_email: user?.email,
        sub_type: kemasanClean || null
      };

      await performSave({ ...newData, _targetTable: targetTable });
    } catch (error: any) {
      addToast('Gagal memverifikasi pemetaan: ' + error.message, 'error');
    }
  };

  const performSave = async (data: any, existingId?: string) => {
    try {
      const targetTable = data._targetTable || 'inventory';
      const cleanData = { ...data };
      delete cleanData._targetTable; // Remove helper before saving

      // Pastikan SKU selalu berupa nama deskripsi SKU asli, bukan angka ID
      if (cleanData.sku) {
        cleanData.sku = resolveSku(cleanData.sku);
      }

      let error;
      if (existingId) {
        const oldItem1 = inventory.find(i => i.id === existingId);
        const oldItem2 = inventory2.find(i => i.id === existingId);
        const oldItem3 = inventory3.find(i => i.id === existingId);
        const oldItem4 = inventory4.find(i => i.id === existingId);
        const oldItem5 = inventory5.find(i => i.id === existingId);
        const oldItem = oldItem1 || oldItem2 || oldItem3 || oldItem4 || oldItem5;

        const { error: updateErr } = await supabase
          .from(targetTable)
          .update({
            sku: cleanData.sku,
            qty: 1,
            user_email: user?.email,
            sub_type: cleanData.sub_type || null
          })
          .eq('id', existingId);
        error = updateErr;

        await logActivity('UPDATE', targetTable, cleanData.shelf_id, oldItem, { ...oldItem, sku: cleanData.sku, user_email: user?.email });
      } else {
        const { error: insertErr } = await supabase
          .from(targetTable) // Save to the specified target table
          .insert(cleanData);
        error = insertErr;

        await logActivity('INSERT', targetTable, cleanData.shelf_id, null, cleanData);
      }

      if (error) throw error;

      await syncInventoryOnly();

      addToast(`Rak ${cleanData.shelf_id} berhasil dipetakan ke ${getStageLabel(targetTable)}!`, 'success');
      setSkuSearch('');
      setIdSearch('');
      setRakSearch('');
      setKemasanSearch('');
      setDuplicateWarning({ show: false });

      if (mappingMode === 'auto') {
        // Mode otomatis: tetap di stasiun pemetaan, ID & Rak langsung bergulir ke slot berikutnya.
        // Kalau staf mengetik nomor sendiri ("Mulai dari"), nomor itu dipakai apa adanya untuk slot
        // yang barusan disimpan — jadi setelah sukses nomornya WAJIB maju ke slot kosong berikutnya
        // supaya rak yang sama tidak dipilih dua kali.
        setMappingForm(prev => ({ ...prev, kemasan: '', sku: '' }));
        if (String(autoStartInput ?? '').trim() !== '') {
          const savedNumber = autoSlot.nextNumber ?? autoSlot.startFrom;
          const nextFree = autoSlot.skipTo;
          // Maju ke slot kosong berikutnya; kalau sudah mentok di batas maks, kembalikan ke
          // mode otomatis supaya status rak penuh/sisa slot terlihat jelas.
          applyAutoStart(nextFree !== null && nextFree > savedNumber ? nextFree : null);
        }
        addToast('Siap lanjut ke slot rak berikutnya. Pilih Kemasan & SKU lagi.', 'info');
      } else {
        setMappingForm({ id: '', rak: '', kemasan: '', sku: '' });
        setActiveTab('dashboard');
      }
    } catch (error: any) {
      addToast('Gagal menyimpan pemetaan: ' + error.message, 'error');
    }
  };

  const confirmOverwrite = async () => {
    if (duplicateWarning.newData) {
      await performSave(duplicateWarning.newData, duplicateWarning.existingId);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const oldItem1 = inventory.find(i => i.id === id);
      const oldItem2 = inventory2.find(i => i.id === id);
      const oldItem3 = inventory3.find(i => i.id === id);
      const oldItem4 = inventory4.find(i => i.id === id);
      const oldItem5 = inventory5.find(i => i.id === id);
      const oldItem = oldItem1 || oldItem2 || oldItem3 || oldItem4 || oldItem5;
      const targetTable = oldItem1 ? 'inventory' : oldItem2 ? 'inventory2' : oldItem3 ? 'inventory3' : oldItem4 ? 'inventory4' : 'inventory5';

      const { error } = await supabase.from(targetTable).delete().eq('id', id);
      if (error) throw error;

      await logActivity('DELETE', targetTable, oldItem?.shelfId || id, oldItem, null);

      // Force instant UI refresh
      if (oldItem1) setInventory(prev => prev.filter(i => i.id !== id));
      if (oldItem2) setInventory2(prev => prev.filter(i => i.id !== id));
      if (oldItem3) setInventory3(prev => prev.filter(i => i.id !== id));
      if (oldItem4) setInventory4(prev => prev.filter(i => i.id !== id));
      if (oldItem5) setInventory5(prev => prev.filter(i => i.id !== id));

      addToast('Item dihapus dari inventaris.', 'success');
      setIsDeleting(null);
    } catch (error: any) {
      addToast('Gagal menghapus item: ' + error.message, 'error');
    }
  };

  const handleConfirmVerify = async () => {
    if (!verifyData) return;
    try {
      let finalSku = verifyData.sku;
      let finalShelfId = verifyData.shelfId;

      if (verifyData.isManual) {
        finalSku = manualVerifyForm.sku;

        if (!finalSku) {
          addToast('SKU tidak boleh kosong', 'error');
          return;
        }

        if (manualVerifyForm.rackStatus === 'ASSIGNED') {
          const p1 = manualVerifyForm.part1.trim();
          const p2 = manualVerifyForm.part2.trim();

          if (!p1 || !p2) {
            addToast('Lokasi rak (ID dan Rak) tidak lengkap', 'error');
            return;
          }

          finalShelfId = `${p1}-${p2}`.toUpperCase();
        } else {
          finalShelfId = '';
        }
      }

      const insertData: any = {
        sku: finalSku,
        shelf_id: finalShelfId || null,
        user_email: user?.email || 'unknown',
        rack_status: verifyData.isManual ? manualVerifyForm.rackStatus : 'ASSIGNED'
      };
      const { error } = await supabase.from('scan_verifications').insert(insertData);
      if (error) throw error;
      const statusLabel = manualVerifyForm.rackStatus === 'BARANG_BARU' ? ' (Barang Baru)' : manualVerifyForm.rackStatus === 'BELUM_ADA_RAK' ? ' (Belum Ada Rak)' : '';
      addToast(`Verifikasi berhasil disimpan!${statusLabel}`, 'success');
      setVerifyData(null);
      setManualVerifyForm({ sku: '', part1: '', part2: '', part3: '', part4: '', rackStatus: 'ASSIGNED' });
      fetchData();
    } catch (e: any) {
      addToast('Gagal menyimpan verifikasi: ' + e.message, 'error');
    }
  };

  // Custom Dashboard Complex Sorting function
  const sortCoordData = (data: InventoryItem[], sortType: 'date' | 'rak' | 'rak_desc' | 'kolom' | 'level') => {
    if (sortType === 'date') return data; // Default from DB is already ordered by date descending

    return [...data].sort((a, b) => {
      const partsA = (a.shelfId || '').split('-');
      const partsB = (b.shelfId || '').split('-');

      const lorongA = parseInt(partsA[0]) || 0;
      const lorongB = parseInt(partsB[0]) || 0;
      const areaA = partsA[1] || '';
      const areaB = partsB[1] || '';
      const kolomA = parseInt(partsA[2]) || 0;
      const kolomB = parseInt(partsB[2]) || 0;
      const levelA = parseInt(partsA[3]) || 0;
      const levelB = parseInt(partsB[3]) || 0;

      if (sortType === 'rak' || sortType === 'rak_desc') {
        const modifier = sortType === 'rak_desc' ? -1 : 1;
        // Priority: Lorong -> Area Length -> Area Lexical -> Kolom -> Level
        if (lorongA !== lorongB) return (lorongA - lorongB) * modifier;
        if (areaA.length !== areaB.length) return (areaA.length - areaB.length) * modifier;
        if (areaA !== areaB) return areaA.localeCompare(areaB) * modifier;
        if (kolomA !== kolomB) return (kolomA - kolomB) * modifier;
        return (levelA - levelB) * modifier;
      }

      if (sortType === 'kolom') {
        // Priority: Kolom -> Lorong -> Area -> Level
        if (kolomA !== kolomB) return kolomA - kolomB;
        if (lorongA !== lorongB) return lorongA - lorongB;
        if (areaA.length !== areaB.length) return areaA.length - areaB.length;
        if (areaA !== areaB) return areaA.localeCompare(areaB);
        return levelA - levelB;
      }

      if (sortType === 'level') {
        // Priority: Level -> Lorong -> Area -> Kolom
        if (levelA !== levelB) return levelA - levelB;
        if (lorongA !== lorongB) return lorongA - lorongB;
        if (areaA.length !== areaB.length) return areaA.length - areaB.length;
        if (areaA !== areaB) return areaA.localeCompare(areaB);
        return kolomA - kolomB;
      }

      return 0;
    });
  };

  const filteredInventory = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    let result = inventory;
    if (q) {
      const words = q.split(/\s+/).filter(Boolean);
      result = inventory.filter(item => {
        const shelfId = (item.shelfId || '').toLowerCase();
        const sku = (item.sku || '').toLowerCase();
        const realSku = resolveSku(item.sku).toLowerCase();
        if (searchType === 'sku') {
          return words.every(w => sku.includes(w) || realSku.includes(w));
        } else {
          return words.every(w => shelfId.includes(w));
        }
      });
    }
    return sortCoordData(result, dashboardSort);
  }, [inventory, searchQuery, dashboardSort, searchType]);

  const filteredInventory2 = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    let result = inventory2;
    if (q) {
      const words = q.split(/\s+/).filter(Boolean);
      result = inventory2.filter(item => {
        const shelfId = (item.shelfId || '').toLowerCase();
        const sku = (item.sku || '').toLowerCase();
        const realSku = resolveSku(item.sku).toLowerCase();
        if (searchType === 'sku') {
          return words.every(w => sku.includes(w) || realSku.includes(w));
        } else {
          return words.every(w => shelfId.includes(w));
        }
      });
    }
    return sortCoordData(result, dashboardSort);
  }, [inventory2, searchQuery, dashboardSort, searchType]);

  const filteredInventory3 = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    let result = inventory3;
    if (q) {
      const words = q.split(/\s+/).filter(Boolean);
      result = inventory3.filter(item => {
        const shelfId = (item.shelfId || '').toLowerCase();
        const sku = (item.sku || '').toLowerCase();
        const realSku = resolveSku(item.sku).toLowerCase();
        if (searchType === 'sku') {
          return words.every(w => sku.includes(w) || realSku.includes(w));
        } else {
          return words.every(w => shelfId.includes(w));
        }
      });
    }
    return sortCoordData(result, dashboardSort);
  }, [inventory3, searchQuery, dashboardSort, searchType]);

  const filteredInventory4 = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    let result = inventory4;
    if (q) {
      const words = q.split(/\s+/).filter(Boolean);
      result = inventory4.filter(item => {
        const shelfId = (item.shelfId || '').toLowerCase();
        const sku = (item.sku || '').toLowerCase();
        const realSku = resolveSku(item.sku).toLowerCase();
        if (searchType === 'sku') {
          return words.every(w => sku.includes(w) || realSku.includes(w));
        } else {
          return words.every(w => shelfId.includes(w));
        }
      });
    }
    return sortCoordData(result, dashboardSort);
  }, [inventory4, searchQuery, dashboardSort, searchType]);

  const filteredInventory5 = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    let result = inventory5;
    if (q) {
      const words = q.split(/\s+/).filter(Boolean);
      result = inventory5.filter(item => {
        const shelfId = (item.shelfId || '').toLowerCase();
        const sku = (item.sku || '').toLowerCase();
        const realSku = resolveSku(item.sku).toLowerCase();
        if (searchType === 'sku') {
          return words.every(w => sku.includes(w) || realSku.includes(w));
        } else {
          return words.every(w => shelfId.includes(w));
        }
      });
    }
    return sortCoordData(result, dashboardSort);
  }, [inventory5, searchQuery, dashboardSort, searchType]);

  const filteredMaster = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    console.log(`[V3-FILTER] searchQuery state = "${searchQuery}", trimmed q = "${q}", searchType = ${searchType}, totalMaster = ${allInventoryMaster.length}`);
    if (!q) {
      console.log(`[V3-FILTER] No query, returning first 100 of ${allInventoryMaster.length} items`);
      return allInventoryMaster.slice(0, 100);
    }
    // Use the FULL query string as a single search term (no word splitting)
    // This ensures "md-100" is matched as one complete string, not split into "md" and "100"
    const results = allInventoryMaster.filter(item => {
      if (searchType === 'sku') {
        const skuLower = (item.sku || '').toLowerCase();
        const match = skuLower.includes(q);
        return match;
      } else {
        const shelfLower = (item.shelfId || '').toLowerCase();
        const match = shelfLower.includes(q);
        return match;
      }
    });
    console.log(`[V3-FILTER] Query: "${q}", Type: ${searchType}, Total: ${allInventoryMaster.length}, Matches: ${results.length}`);
    if (results.length > 0 && results.length <= 5) {
      results.forEach(r => console.log(`  [V3-MATCH] SKU="${r.sku}", Shelf="${r.shelfId}"`));
    }
    return results.slice(0, 100);
  }, [allInventoryMaster, searchQuery, searchType]);


  // --- Kalkulasi Duplikat SKU & ID Rak Sama SKU Beda untuk Dasbor ---
  // PENTING: laporan duplikat dihitung PER TAHAP, mengikuti tahap pemetaan yang aktif.
  // Tahap 1 = tabel inventory, Tahap 2 = tabel inventory2, dst.
  // Rak atau SKU yang sama di tahap berbeda BUKAN duplikat karena tabelnya berbeda,
  // jadi data antar tahap tidak boleh digabung di laporan operator.
  const activeStageItems = useMemo(() => {
    const stageKey = activeMappingStage;
    const stageLabel = getStageLabel(stageKey);
    return (stageInventorySources[stageKey] || []).map(item => ({
      ...item,
      _stageTable: stageKey,
      _stageLabel: stageLabel
    })) as (InventoryItem & { _stageTable: string; _stageLabel: string })[];
  }, [stageInventorySources, activeMappingStage]);

  const duplicateDashboardItems = useMemo(() => {
    const itemsWithStage = activeStageItems;

    const skuGroups = new Map<string, typeof itemsWithStage>();
    for (const it of itemsWithStage) {
      const key = (it.sku || '').trim().toLowerCase();
      if (!key) continue;
      if (!skuGroups.has(key)) {
        skuGroups.set(key, []);
      }
      skuGroups.get(key)!.push(it);
    }

    const results: typeof itemsWithStage = [];
    skuGroups.forEach((group) => {
      const uniqueShelves = new Set(group.map(g => (g.shelfId || '').trim().toUpperCase()));
      if (uniqueShelves.size > 1) {
        results.push(...group);
      }
    });

    return results.sort((a, b) => {
      const cmp = (a.sku || '').localeCompare(b.sku || '', 'id-ID');
      if (cmp !== 0) return cmp;
      return new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
    });
  }, [activeStageItems]);

  const filteredDuplicateDashboard = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return duplicateDashboardItems;
    return duplicateDashboardItems.filter(item =>
      (item.sku || '').toLowerCase().includes(q) ||
      (item.shelfId || '').toLowerCase().includes(q) ||
      (item.userEmail || '').toLowerCase().includes(q)
    );
  }, [duplicateDashboardItems, searchQuery]);

  // Cek ID rak sama tapi SKU berbeda — HANYA di tahap aktif (Tahap 1 / 2 / 3 / 4 / 5).
  // Contoh: rak B1-34 dipakai SKU A di Tahap 1 dan SKU B di Tahap 2 -> bukan duplikat,
  // karena keduanya tersimpan di tabel berbeda. Yang dicek hanya tabrakan di tahap ini.
  const duplicateShelfDashboardItems = useMemo(() => {
    const itemsWithStage = activeStageItems;

    const shelfGroups = new Map<string, typeof itemsWithStage>();
    for (const it of itemsWithStage) {
      const key = (it.shelfId || '').trim().toUpperCase();
      if (!key || key === '-') continue;
      if (!shelfGroups.has(key)) {
        shelfGroups.set(key, []);
      }
      shelfGroups.get(key)!.push(it);
    }

    const results: typeof itemsWithStage = [];
    shelfGroups.forEach((group) => {
      const uniqueSkus = new Set(
        group
          .map(g => resolveSku(g.sku || '').trim().toLowerCase())
          .filter(s => s && s !== '-')
      );
      if (uniqueSkus.size > 1) {
        results.push(...group);
      }
    });

    return results.sort((a, b) => {
      const shelfCmp = (a.shelfId || '').localeCompare(b.shelfId || '', 'id-ID');
      if (shelfCmp !== 0) return shelfCmp;
      const skuCmp = resolveSku(a.sku || '').localeCompare(resolveSku(b.sku || ''), 'id-ID');
      if (skuCmp !== 0) return skuCmp;
      return new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
    });
  }, [activeStageItems, skuMaster]);

  const filteredDuplicateShelfDashboard = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return duplicateShelfDashboardItems;
    return duplicateShelfDashboardItems.filter(item =>
      (item.shelfId || '').toLowerCase().includes(q) ||
      (item.sku || '').toLowerCase().includes(q) ||
      resolveSku(item.sku || '').toLowerCase().includes(q) ||
      (item.userEmail || '').toLowerCase().includes(q) ||
      (item._stageLabel || '').toLowerCase().includes(q)
    );
  }, [duplicateShelfDashboardItems, searchQuery, skuMaster]);

  const openEditDupDashboard = (item: any) => {
    const parts = (item.shelfId || '').split('-');
    let idPart = '';
    let rakPart = '';
    let kemasanPart = '';
    if (parts.length >= 3) {
      idPart = parts[0] || '';
      rakPart = parts[1] || '';
      kemasanPart = parts.slice(2).join('-');
    } else if (parts.length === 2) {
      idPart = parts[0] || '';
      rakPart = parts[1] || '';
    } else {
      idPart = parts[0] || '';
    }
    setEditingDupDashboardItem({
      id: item.id,
      shelfId: item.shelfId,
      sku: item.sku,
      userEmail: item.userEmail,
      _stageTable: item._stageTable,
      _stageLabel: item._stageLabel,
      editHistory: item.editHistory || item.edit_history || []
    });
    setEditDupDashboardForm({
      idPart,
      rakPart,
      kemasanPart,
      sku: item.sku
    });
  };

  const handleSaveDupDashboardEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDupDashboardItem) return;
    if (!editDupDashboardForm.idPart.trim() || !editDupDashboardForm.rakPart.trim() || !editDupDashboardForm.sku.trim()) {
      addToast('Harap lengkapi Kolom ID, Rak, dan SKU.', 'error');
      return;
    }

    const kemasanClean = editDupDashboardForm.kemasanPart.trim().toUpperCase();
    const newShelf = kemasanClean
      ? `${editDupDashboardForm.idPart.trim()}-${editDupDashboardForm.rakPart.trim()}-${kemasanClean}`.toUpperCase()
      : `${editDupDashboardForm.idPart.trim()}-${editDupDashboardForm.rakPart.trim()}`.toUpperCase();
    const newSku = editDupDashboardForm.sku.trim();

    setIsSavingDupDashboardEdit(true);
    try {
      const existingHistory = Array.isArray(editingDupDashboardItem.editHistory) ? editingDupDashboardItem.editHistory : [];
      const historyEntry = {
        edited_at: new Date().toISOString(),
        edited_by: user?.email || 'admin',
        previous_user: editingDupDashboardItem.userEmail || 'unknown',
        previous_shelf: editingDupDashboardItem.shelfId,
        new_shelf: newShelf,
        previous_sku: editingDupDashboardItem.sku,
        new_sku: newSku
      };
      const updatedHistory = [historyEntry, ...existingHistory];

      const { error } = await supabase
        .from(editingDupDashboardItem._stageTable)
        .update({
          shelf_id: newShelf,
          sku: newSku,
          sub_type: kemasanClean || null,
          user_email: user?.email, // Kolom user terupdate ke email yang merevisi!
          edit_history: updatedHistory
        })
        .eq('id', editingDupDashboardItem.id);

      if (error) throw error;

      await logActivity('UPDATE_DUPLICATE_REVISION', editingDupDashboardItem._stageTable, newShelf, editingDupDashboardItem, {
        ...editingDupDashboardItem,
        shelf_id: newShelf,
        sku: newSku,
        user_email: user?.email,
        edit_history: updatedHistory
      });

      addToast('Data pemetaan duplikat berhasil direvisi & email penginput diperbarui!', 'success');
      setEditingDupDashboardItem(null);
      await syncInventoryOnly();
    } catch (err: any) {
      addToast('Gagal merevisi data: ' + err.message, 'error');
    } finally {
      setIsSavingDupDashboardEdit(false);
    }
  };

  // --- Print Queue & History Helpers ---
  const findShelfForSku = (targetSku: string): string => {
    const clean = targetSku.trim().toLowerCase();
    if (!clean) return '-';

    const m1 = inventory.find(i => resolveSku(i.sku || '').trim().toLowerCase() === clean);
    if (m1?.shelfId) return m1.shelfId;
    const m2 = inventory2.find(i => resolveSku(i.sku || '').trim().toLowerCase() === clean);
    if (m2?.shelfId) return m2.shelfId;
    const m3 = inventory3.find(i => resolveSku(i.sku || '').trim().toLowerCase() === clean);
    if (m3?.shelfId) return m3.shelfId;
    const m4 = inventory4.find(i => resolveSku(i.sku || '').trim().toLowerCase() === clean);
    if (m4?.shelfId) return m4.shelfId;
    const m5 = inventory5.find(i => resolveSku(i.sku || '').trim().toLowerCase() === clean);
    if (m5?.shelfId) return m5.shelfId;
    const ma = allInventoryMaster.find(i => resolveSku(i.sku || '').trim().toLowerCase() === clean);
    if (ma?.shelfId) return ma.shelfId;
    return '-';
  };

  const fetchPrintQueue = async () => {
    setIsLoadingPrintQueue(true);
    try {
      const { data, error } = await supabase
        .from('print_queue')
        .select('*')
        .order('created_at', { ascending: false });
      if (!error && data) {
        setPrintQueue(data);
      }
    } catch (e) {
      console.error('Error fetch print queue:', e);
    } finally {
      setIsLoadingPrintQueue(false);
    }
  };

  const fetchPrintHistory = async () => {
    try {
      const { data, error } = await supabase
        .from('print_history')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(50);
      if (!error && data) {
        setPrintHistory(data);
      }
    } catch (e) {
      console.error('Error fetch print history:', e);
    }
  };

  const handleAddBulkPrint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (addPrintMode === 'single') {
      const sku = singlePrintSku.trim();
      if (!sku) {
        addToast('Harap masukkan SKU.', 'error');
        return;
      }
      const shelf = singlePrintShelf.trim() || findShelfForSku(sku);
      setIsSubmittingPrint(true);
      try {
        const { error } = await supabase.from('print_queue').insert([{
          shelf_id: shelf,
          sku: resolveSku(sku),
          created_by: user?.email || 'staf'
        }]);
        if (error) throw error;
        addToast(`SKU ${sku} berhasil ditambahkan ke antrean cetak!`, 'success');
        setSinglePrintSku('');
        setSinglePrintShelf('');
        setShowAddPrintModal(false);
        fetchPrintQueue();
      } catch (err: any) {
        addToast('Gagal menambahkan: ' + err.message, 'error');
      } finally {
        setIsSubmittingPrint(false);
      }
      return;
    }

    const raw = bulkPrintInput.trim();
    if (!raw) {
      addToast('Harap tempel daftar SKU.', 'error');
      return;
    }

    const lines = raw.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    if (lines.length === 0) return;

    setIsSubmittingPrint(true);
    try {
      const toInsert: { shelf_id: string; sku: string; created_by?: string }[] = [];
      for (const line of lines) {
        let shelf = '-';
        let sku = line;
        if (line.includes('\t')) {
          const parts = line.split('\t').map(p => p.trim()).filter(Boolean);
          if (parts.length >= 2) {
            shelf = parts[0];
            sku = parts[1];
          } else {
            sku = parts[0];
            shelf = findShelfForSku(sku);
          }
        } else if (line.includes(',') && !line.includes(' ')) {
          const parts = line.split(',').map(p => p.trim()).filter(Boolean);
          if (parts.length >= 2) {
            shelf = parts[0];
            sku = parts[1];
          } else {
            sku = parts[0];
            shelf = findShelfForSku(sku);
          }
        } else {
          sku = line;
          shelf = findShelfForSku(sku);
        }
        toInsert.push({
          shelf_id: shelf,
          sku: resolveSku(sku).trim(),
          created_by: user?.email || 'staf'
        });
      }

      const { error } = await supabase.from('print_queue').insert(toInsert);
      if (error) throw error;

      addToast(`Berhasil menambahkan ${toInsert.length} SKU ke antrean cetak!`, 'success');
      setBulkPrintInput('');
      setShowAddPrintModal(false);
      fetchPrintQueue();
    } catch (err: any) {
      addToast('Gagal menambahkan ke antrean: ' + err.message, 'error');
    } finally {
      setIsSubmittingPrint(false);
    }
  };

  const handleDeletePrintQueueItem = async (id: string) => {
    try {
      const { error } = await supabase.from('print_queue').delete().eq('id', id);
      if (error) throw error;
      setPrintQueue(prev => prev.filter(p => p.id !== id));
      addToast('Item dihapus dari antrean cetak', 'info');
    } catch (e: any) {
      addToast('Gagal menghapus item: ' + e.message, 'error');
    }
  };

  const handleResetPrintQueue = async () => {
    if (printQueue.length === 0) {
      addToast('Antrean cetak sudah kosong.', 'info');
      setShowResetConfirmModal(false);
      return;
    }

    setIsResettingPrint(true);
    const count = printQueue.length;
    try {
      const now = new Date();
      const formattedDate = new Intl.DateTimeFormat('id-ID', {
        day: '2-digit', month: 'short', year: 'numeric',
        hour: '2-digit', minute: '2-digit'
      }).format(now);

      const historySession = {
        title: `Sesi Cetak - ${formattedDate} (${count} SKU)`,
        total_items: count,
        items: printQueue.map(i => ({ shelf_id: i.shelf_id, sku: i.sku })),
        created_by: user?.email || 'staf',
        created_at: now.toISOString()
      };

      try {
        const { error: histErr } = await supabase.from('print_history').insert([historySession]);
        if (histErr) {
          console.warn('Gagal simpan ke riwayat print_history:', histErr);
        } else {
          fetchPrintHistory();
        }
      } catch (histCatch) {
        console.warn('Catatan: print_history insert error:', histCatch);
      }

      const { error: delErr } = await supabase.from('print_queue').delete().neq('id', '00000000-0000-0000-0000-000000000000');
      if (delErr) throw delErr;

      setPrintQueue([]);
      setPrintPage(1);
      setShowResetConfirmModal(false);
      addToast(`Seluruh antrean (${count} SKU) berhasil dihapus & direset!`, 'success');
    } catch (err: any) {
      addToast('Gagal mereset antrean: ' + (err.message || 'Terjadi kesalahan'), 'error');
    } finally {
      setIsResettingPrint(false);
    }
  };

  const handleRestoreHistoryToQueue = async (session: { id: string; title: string; total_items: number; items: { shelf_id: string; sku: string }[]; created_at: string; created_by?: string }) => {
    if (!session.items || session.items.length === 0) {
      addToast('Riwayat ini tidak memiliki item.', 'error');
      return;
    }

    const confirmMsg = `Pulihkan ${session.items.length} SKU dari sesi "${session.title}" ke Antrean Cetak? Data ini akan dimasukkan kembali ke antrean aktif untuk dicetak ulang.`;
    if (!window.confirm(confirmMsg)) return;

    try {
      const toInsert = session.items.map(it => ({
        shelf_id: it.shelf_id || '-',
        sku: it.sku,
        created_by: user?.email || 'staf'
      }));

      const { error } = await supabase.from('print_queue').insert(toInsert);
      if (error) throw error;

      addToast(`Berhasil memulihkan ${toInsert.length} SKU ke antrean cetak!`, 'success');
      setPrintSubTab('queue');
      setPrintPage(1);
      setPreviewHistorySession(null);
      fetchPrintQueue();
    } catch (e: any) {
      addToast('Gagal memulihkan riwayat: ' + e.message, 'error');
    }
  };

  // Filtered Print Queue
  const filteredPrintQueue = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return printQueue;
    return printQueue.filter(item =>
      (item.sku || '').toLowerCase().includes(q) ||
      (item.shelf_id || '').toLowerCase().includes(q)
    );
  }, [printQueue, searchQuery]);

  const totalPrintPages = Math.max(1, Math.ceil(filteredPrintQueue.length / printPageSize));
  const safePrintPage = Math.min(Math.max(1, printPage), totalPrintPages);

  const pagedPrintQueue = useMemo(() => {
    if (printPageSize >= 99999) return filteredPrintQueue;
    const start = (safePrintPage - 1) * printPageSize;
    return filteredPrintQueue.slice(start, start + printPageSize);
  }, [filteredPrintQueue, safePrintPage, printPageSize]);

  // Cetak memakai SELURUH antrean terfilter, bukan hanya halaman yang tampil
  const allPrintLeftColumn = useMemo(() => {
    return filteredPrintQueue.slice(0, Math.ceil(filteredPrintQueue.length / 2));
  }, [filteredPrintQueue]);

  const allPrintRightColumn = useMemo(() => {
    return filteredPrintQueue.slice(Math.ceil(filteredPrintQueue.length / 2));
  }, [filteredPrintQueue]);

  const leftColumnQueue = useMemo(() => {
    return pagedPrintQueue.slice(0, Math.ceil(pagedPrintQueue.length / 2));
  }, [pagedPrintQueue]);

  const rightColumnQueue = useMemo(() => {
    return pagedPrintQueue.slice(Math.ceil(pagedPrintQueue.length / 2));
  }, [pagedPrintQueue]);

  const handleExportPrintQueue = () => {
    if (filteredPrintQueue.length === 0) {
      addToast('Tidak ada data dalam antrean cetak untuk diekspor.', 'error');
      return;
    }

    const exportData = filteredPrintQueue.map((item, idx) => ({
      'No': idx + 1,
      'Koordinat Rak': item.shelf_id,
      'SKU': item.sku,
      'Waktu Ditambahkan': item.created_at ? new Date(item.created_at).toLocaleString('id-ID') : '-'
    }));

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(exportData);
    XLSX.utils.book_append_sheet(wb, ws, 'Daftar_Cetak_SKU');
    const nowStr = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, `List_Cetak_SKU_${nowStr}.xlsx`);
    addToast(`Berhasil mengekspor ${exportData.length} data ke Excel!`, 'success');
  };

  const handleCopyAllPrintText = () => {
    if (filteredPrintQueue.length === 0) {
      addToast('Tidak ada data untuk disalin.', 'error');
      return;
    }

    const textLines = filteredPrintQueue.map(item => `${item.shelf_id}\t${item.sku}`).join('\n');

    navigator.clipboard.writeText(textLines).then(() => {
      addToast(`Berhasil menyalin seluruh ${filteredPrintQueue.length} data (semua halaman) ke clipboard!`, 'success');
    }).catch(() => {
      addToast('Gagal menyalin teks ke clipboard.', 'error');
    });
  };

  // --- Stage Item Picker Helpers (Pilih SKU satu-per-satu dari Tahap 1 - 5) ---
  type PickerItem = { id: string; shelf_id: string; sku: string; stage: string };

  // Semua baris dari Tahap 1-5 beserta peta id -> baris.
  // Peta ini dipakai saat menambah ke antrean supaya pilihan dari tahap/halaman lain tetap terbaca.
  const allPickerItems = useMemo<PickerItem[]>(() => {
    const l1 = inventory.map(item => ({ id: `inv1_${item.id}`, shelf_id: item.shelfId || '-', sku: item.sku || '-', stage: 'Tahap 1' }));
    const l2 = inventory2.map(item => ({ id: `inv2_${item.id}`, shelf_id: item.shelfId || '-', sku: item.sku || '-', stage: 'Tahap 2' }));
    const l3 = inventory3.map(item => ({ id: `inv3_${item.id}`, shelf_id: item.shelfId || '-', sku: item.sku || '-', stage: 'Tahap 3' }));
    const l4 = inventory4.map(item => ({ id: `inv4_${item.id}`, shelf_id: item.shelfId || '-', sku: item.sku || '-', stage: 'Tahap 4' }));
    const l5 = inventory5.map(item => ({ id: `inv5_${item.id}`, shelf_id: item.shelfId || '-', sku: item.sku || '-', stage: 'Tahap 5' }));
    return [...l1, ...l2, ...l3, ...l4, ...l5];
  }, [inventory, inventory2, inventory3, inventory4, inventory5]);

  const pickerItemById = useMemo(() => {
    const map = new Map<string, PickerItem>();
    allPickerItems.forEach(item => map.set(item.id, item));
    return map;
  }, [allPickerItems]);

  const pickerAvailableItems = useMemo<PickerItem[]>(() => {
    if (pickerStage === 'all') return allPickerItems;
    return allPickerItems.filter(item => item.id.startsWith(
      pickerStage === 'inventory' ? 'inv1_' : `inv${pickerStage.replace('inventory', '')}_`
    ));
  }, [pickerStage, allPickerItems]);

  const filteredPickerItems = useMemo(() => {
    const q = pickerSearch.toLowerCase().trim();
    if (!q) return pickerAvailableItems;
    return pickerAvailableItems.filter(item =>
      (item.sku || '').toLowerCase().includes(q) ||
      (item.shelf_id || '').toLowerCase().includes(q)
    );
  }, [pickerAvailableItems, pickerSearch]);

  const totalPickerPages = Math.max(1, Math.ceil(filteredPickerItems.length / pickerPageSize));
  const safePickerPage = Math.min(Math.max(1, pickerPage), totalPickerPages);

  const pagedPickerItems = useMemo(() => {
    if (pickerPageSize >= 99999) return filteredPickerItems;
    const start = (safePickerPage - 1) * pickerPageSize;
    return filteredPickerItems.slice(start, start + pickerPageSize);
  }, [filteredPickerItems, safePickerPage, pickerPageSize]);

  // Berapa banyak hasil filter (semua halaman) yang sudah terpilih
  const selectedFilteredCount = useMemo(
    () => filteredPickerItems.reduce((acc, item) => acc + (pickerSelectedIds.has(item.id) ? 1 : 0), 0),
    [filteredPickerItems, pickerSelectedIds]
  );
  const isAllFilteredSelected = filteredPickerItems.length > 0 && selectedFilteredCount === filteredPickerItems.length;
  const isSomeFilteredSelected = selectedFilteredCount > 0 && selectedFilteredCount < filteredPickerItems.length;
  const pagedAllSelected = pagedPickerItems.length > 0 && pagedPickerItems.every(i => pickerSelectedIds.has(i.id));
  const pickerSelectAllRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (pickerSelectAllRef.current) {
      pickerSelectAllRef.current.indeterminate = isSomeFilteredSelected;
    }
  }, [isSomeFilteredSelected]);

  // Check if an SKU is already in printQueue
  const printQueueSkuSet = useMemo(() => {
    return new Set(printQueue.map(p => (p.sku || '').toLowerCase().trim()));
  }, [printQueue]);

  // Tambahkan 1 item langsung dari picker ke print_queue
  const handleAddSingleFromPicker = async (item: { shelf_id: string; sku: string }) => {
    try {
      const toInsert = {
        shelf_id: item.shelf_id,
        sku: item.sku,
        created_by: user?.email || 'staf'
      };
      const { data, error } = await supabase.from('print_queue').insert([toInsert]).select();
      if (error) throw error;
      if (data && data[0]) {
        setPrintQueue(prev => [data[0], ...prev]);
      } else {
        fetchPrintQueue();
      }
      addToast(`SKU ${item.sku} (${item.shelf_id}) berhasil ditambahkan ke antrean cetak!`, 'success');
    } catch (err: any) {
      addToast('Gagal menambahkan SKU: ' + err.message, 'error');
    }
  };

  // Tambahkan semua yang dicentang dari picker ke print_queue.
  // Pilihan dibaca dari peta id gabungan Tahap 1-5, jadi SKU dari halaman lain tetap ikut.
  const handleAddSelectedFromPicker = async () => {
    if (pickerSelectedIds.size === 0) {
      addToast('Pilih setidaknya 1 SKU terlebih dahulu.', 'error');
      return;
    }

    const selectedItems: PickerItem[] = [];
    pickerSelectedIds.forEach(id => {
      const item = pickerItemById.get(id);
      if (item) selectedItems.push(item);
    });
    if (selectedItems.length === 0) {
      setPickerSelectedIds(new Set());
      addToast('Pilihan tidak lagi tersedia di data tahap. Silakan pilih ulang.', 'error');
      return;
    }

    // SKU yang sudah ada di antrean tidak dikirim ulang
    const seenInQueue = new Set(printQueueSkuSet);
    const toInsert: { shelf_id: string; sku: string; created_by: string }[] = [];
    let skippedDuplicate = 0;
    selectedItems.forEach(it => {
      const key = (it.sku || '').toLowerCase().trim();
      if (seenInQueue.has(key)) {
        skippedDuplicate += 1;
        return;
      }
      seenInQueue.add(key);
      toInsert.push({
        shelf_id: it.shelf_id,
        sku: it.sku,
        created_by: user?.email || 'staf'
      });
    });

    if (toInsert.length === 0) {
      addToast(
        `Tidak ada SKU baru. ${skippedDuplicate} SKU terpilih sudah ada di antrean cetak.`,
        'info'
      );
      setPickerSelectedIds(new Set());
      return;
    }

    try {
      // Insert per 500 baris supaya permintaan tidak terlalu besar
      const CHUNK = 500;
      for (let i = 0; i < toInsert.length; i += CHUNK) {
        const { error } = await supabase.from('print_queue').insert(toInsert.slice(i, i + CHUNK));
        if (error) throw error;
      }

      const skippedNote = skippedDuplicate > 0
        ? ` ${skippedDuplicate} SKU dilewati karena sudah ada di antrean.`
        : '';
      addToast(
        `Berhasil menambahkan ${toInsert.length} SKU terpilih ke antrean cetak.${skippedNote}`,
        'success'
      );
      setPickerSelectedIds(new Set());
      setPrintSubTab('queue');
      fetchPrintQueue();
    } catch (err: any) {
      addToast('Gagal menambahkan ke antrean: ' + err.message, 'error');
    }
  };

  const handleTogglePickerSelect = (id: string) => {
    setPickerSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  // Pilih / batal pilih SELURUH hasil filter (semua halaman), bukan hanya halaman yang tampil
  const handleSelectAllFilteredPicker = () => {
    setPickerSelectedIds(prev => {
      const next = new Set(prev);
      if (filteredPickerItems.length > 0 && filteredPickerItems.every(i => next.has(i.id))) {
        filteredPickerItems.forEach(i => next.delete(i.id));
      } else {
        filteredPickerItems.forEach(i => next.add(i.id));
      }
      return next;
    });
  };

  // Pilih / batal pilih hanya baris di halaman yang sedang tampil
  const handleSelectAllCurrentPickerPage = () => {
    setPickerSelectedIds(prev => {
      const next = new Set(prev);
      const allSelected = pagedPickerItems.length > 0 && pagedPickerItems.every(i => next.has(i.id));
      if (allSelected) {
        pagedPickerItems.forEach(i => next.delete(i.id));
      } else {
        pagedPickerItems.forEach(i => next.add(i.id));
      }
      return next;
    });
  };

  const handleClearPickerSelection = () => setPickerSelectedIds(new Set());

  const handlePickStage = (stage: 'inventory' | 'inventory2' | 'inventory3' | 'inventory4' | 'inventory5' | 'all') => {
    pickerStageManualRef.current = true;
    setPickerStage(stage);
    setPickerPage(1);
  };

  const filteredSkus = useMemo(() => {
    const q = skuSearch.toLowerCase().trim();
    let list = skuMaster;
    if (q) {
      list = skuMaster.filter(s =>
        (s.description && s.description.toLowerCase().includes(q)) ||
        (s.skuCode && s.skuCode.toLowerCase().includes(q))
      );
    }
    const sorted = [...list].sort((a, b) => {
      const nameA = (a.description || a.skuCode || '').trim();
      const nameB = (b.description || b.skuCode || '').trim();
      const cmp = nameA.localeCompare(nameB, 'id-ID', { numeric: true, sensitivity: 'base' });
      return skuSortOrder === 'asc' ? cmp : -cmp;
    });
    return sorted.slice(0, 200);
  }, [skuMaster, skuSearch, skuSortOrder]);


  // --- Loading State ---
  const filteredVerifications = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    let result = verifications;
    if (q) {
      const words = q.split(/\s+/).filter(Boolean);
      result = verifications.filter(item => {
        const shelfId = (item.shelf_id || '').toLowerCase();
        const sku = (item.sku || '').toLowerCase();
        if (searchType === 'sku') {
          return words.every(w => sku.includes(w));
        } else {
          return words.every(w => shelfId.includes(w));
        }
      });
    }
    return result;
  }, [verifications, searchQuery, searchType]);

  if (!isAuthReady) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-slate-50">
        <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
        <p className="mt-4 text-slate-600 font-medium">Menghubungkan ke VAULT NEXUS...</p>
      </div>
    );
  }

  // --- Login Screen ---
  if (!user) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-slate-50 p-4 sm:p-6">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white p-6 sm:p-8 rounded-2xl shadow-md border border-slate-200 max-w-sm w-full text-center"
        >
          <div className="bg-slate-900 w-14 h-14 rounded-xl flex items-center justify-center mx-auto mb-5">
            <Layers className="text-white w-7 h-7" aria-hidden="true" />
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mb-2">QR SKU Finder</h1>
          <p className="text-slate-600 mb-7 leading-relaxed text-sm">
            Sistem pencarian SKU gudang berbasis pemindaian QR dan Barcode Rak. Masuk untuk mengakses database.
          </p>
          <button
            type="button"
            onClick={handleLogin}
            className="w-full min-h-[48px] bg-blue-600 hover:bg-blue-700 text-white font-bold py-3.5 px-4 rounded-xl transition-all active:scale-[0.98] flex items-center justify-center gap-2.5 text-sm"
          >
            <UserIcon className="w-5 h-5" aria-hidden="true" />
            Masuk dengan Google
          </button>
        </motion.div>
      </div>
    );
  }


  return (
    <>
      <Routes>
        <Route path="/" element={
          <MainLayout
            user={user}
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            searchQuery={searchQuery}
            setSearchQuery={handleSetSearchQuery}
            searchType={searchType}
            setSearchType={setSearchType}
            isSearchTypeOpen={isSearchTypeOpen}
            setIsSearchTypeOpen={setIsSearchTypeOpen}
            isDeleting={isDeleting}
            setIsDeleting={setIsDeleting}
            handleDelete={handleDelete}
            toasts={toasts}
            isAdmin={isAdmin}
            isSyncing={isSyncing}
            duplicateWarning={duplicateWarning}
            setDuplicateWarning={setDuplicateWarning}
            duplicateRejected={duplicateRejected}
            setDuplicateRejected={setDuplicateRejected}
            confirmOverwrite={confirmOverwrite}
            onRefresh={fetchData}
            onScanClick={() => setScannerMode('search')}
            onVerifyClick={() => setScannerMode('verify')}
          >
            {scannerMode !== 'none' && (
              <BarcodeScanner
                onScan={(code) => {
                  const extractedSku = extractSKU(code);
                  if (scannerMode === 'search') {
                    React.startTransition(() => {
                      handleSetSearchQuery(code);
                    });
                    setScannerMode('none');
                    addToast(`Berhasil scan: ${extractedSku}`, 'success');
                  } else if (scannerMode === 'verify') {
                    setScannerMode('none');
                    const foundItem = allInventoryMaster.find(item => item.sku === extractedSku);
                    if (foundItem) {
                      setVerifyData({ sku: foundItem.sku, shelfId: foundItem.shelfId });
                      addToast(`SKU ditemukan, silakan konfirmasi`, 'success');
                    } else {
                      setVerifyData({ sku: extractedSku, shelfId: '', isManual: true });
                      setManualVerifyForm(prev => ({ ...prev, sku: extractedSku }));
                      addToast(`SKU ${extractedSku} tidak ditemukan, masuk mode manual`, 'info');
                    }
                  }
                }}
                onClose={() => setScannerMode('none')}
              />
            )}
            {activeTab === 'dashboard' && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
                className="space-y-4"
              >
                {/* Bar Tab Tahap Gudang */}
                <div className="border-b border-slate-200 flex items-center justify-between gap-2">
                  <div
                    ref={tabContainerRef}
                    role="tablist"
                    aria-label="Filter Tahap Gudang"
                    className="flex items-center gap-1 overflow-x-auto no-scrollbar scroll-smooth flex-1 min-w-0"
                  >
                    {stageSettings.all_master && (
                      <button
                        type="button"
                        role="tab"
                        aria-selected={dashboardView === 'all_master'}
                        onClick={() => setDashboardView('all_master')}
                        data-active={dashboardView === 'all_master'}
                        className={`shrink-0 min-h-[44px] flex items-center gap-2 px-3 py-2 text-xs sm:text-sm border-b-2 transition-colors whitespace-nowrap ${dashboardView === 'all_master'
                          ? 'border-blue-600 text-slate-900 font-semibold'
                          : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300 font-medium'
                          }`}
                      >
                        <span>Semua data</span>
                        <span className={`font-mono tabular-nums text-xs ${dashboardView === 'all_master' ? 'text-slate-900' : 'text-slate-500'}`}>
                          {allInventoryMaster.length}
                        </span>
                      </button>
                    )}
                    {/* Hanya tab tahap aktif (target pemetaan) yang ditampilkan */}
                    {activeMappingStage === 'inventory' && (
                      <button
                        style={{ order: activeMappingStage === 'inventory' ? -1 : 0 }}
                        type="button"
                        role="tab"
                        aria-selected={dashboardView === 'inventory'}
                        onClick={() => setDashboardView('inventory')}
                        data-active={dashboardView === 'inventory'}
                        className={`shrink-0 min-h-[44px] flex items-center gap-2 px-3 py-2 text-xs sm:text-sm border-b-2 transition-colors whitespace-nowrap ${dashboardView === 'inventory'
                          ? 'border-blue-600 text-slate-900 font-semibold'
                          : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300 font-medium'
                          }`}
                      >
                        <span>Tahap 1</span>
                        <span className={`font-mono tabular-nums text-xs ${dashboardView === 'inventory' ? 'text-slate-900' : 'text-slate-500'}`}>
                          {inventory.length}
                        </span>
                        {activeMappingStage === 'inventory' && (
                          <span className="px-1.5 py-0.5 rounded border border-blue-200 bg-blue-50 text-blue-700 text-[10px] font-semibold uppercase tracking-wide">
                            Tujuan
                          </span>
                        )}
                      </button>
                    )}

                    {/* Tab Duplikat SKU */}
                    <button
                      type="button"
                      role="tab"
                      aria-selected={dashboardView === 'duplicate_sku'}
                      onClick={() => setDashboardView('duplicate_sku')}
                      data-active={dashboardView === 'duplicate_sku'}
                      className={`shrink-0 min-h-[44px] flex items-center gap-2 px-3 py-2 text-xs sm:text-sm border-b-2 transition-colors whitespace-nowrap ${dashboardView === 'duplicate_sku'
                        ? 'border-blue-600 text-slate-900 font-semibold'
                        : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300 font-medium'
                        }`}
                      title={`Tampilkan duplikat SKU di ${getStageLabel(activeMappingStage)} (tabel ${activeMappingStage})`}
                    >
                      {duplicateDashboardItems.length > 0 && (
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" aria-hidden="true" />
                      )}
                      <span>Duplikat SKU</span>
                      <span className={`font-mono tabular-nums text-xs ${dashboardView === 'duplicate_sku'
                        ? 'text-slate-900'
                        : duplicateDashboardItems.length > 0
                          ? 'text-amber-700 font-medium'
                          : 'text-slate-500'
                        }`}>
                        {duplicateDashboardItems.length}
                      </span>
                    </button>

                    {/* Tab Duplikat ID (Koordinat rak sama, SKU berbeda) */}
                    <button
                      type="button"
                      role="tab"
                      aria-selected={dashboardView === 'duplicate_shelf'}
                      onClick={() => setDashboardView('duplicate_shelf')}
                      data-active={dashboardView === 'duplicate_shelf'}
                      className={`shrink-0 min-h-[44px] flex items-center gap-2 px-3 py-2 text-xs sm:text-sm border-b-2 transition-colors whitespace-nowrap ${dashboardView === 'duplicate_shelf'
                        ? 'border-blue-600 text-slate-900 font-semibold'
                        : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300 font-medium'
                        }`}
                      title={`Cek koordinat rak sama dengan SKU berbeda di ${getStageLabel(activeMappingStage)} (tabel ${activeMappingStage})`}
                    >
                      {duplicateShelfDashboardItems.length > 0 && (
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" aria-hidden="true" />
                      )}
                      <span>Duplikat ID</span>
                      <span className={`font-mono tabular-nums text-xs ${dashboardView === 'duplicate_shelf'
                        ? 'text-slate-900'
                        : duplicateShelfDashboardItems.length > 0
                          ? 'text-amber-700 font-medium'
                          : 'text-slate-500'
                        }`}>
                        {duplicateShelfDashboardItems.length}
                      </span>
                    </button>

                    {/* Tab Cetak SKU */}
                    <button
                      type="button"
                      role="tab"
                      aria-selected={dashboardView === 'print_sku'}
                      onClick={() => setDashboardView('print_sku')}
                      data-active={dashboardView === 'print_sku'}
                      className={`shrink-0 min-h-[44px] flex items-center gap-2 px-3 py-2 text-xs sm:text-sm border-b-2 transition-colors whitespace-nowrap ${dashboardView === 'print_sku'
                        ? 'border-blue-600 text-slate-900 font-semibold'
                        : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300 font-medium'
                        }`}
                      title="Daftar SKU yang akan dicetak"
                    >
                      <span>Cetak SKU</span>
                      <span className={`font-mono tabular-nums text-xs ${dashboardView === 'print_sku' ? 'text-slate-900' : 'text-slate-500'}`}>
                        {printQueue.length}
                      </span>
                    </button>

                    {/* Tautan eksternal cetak di samping tab Cetak SKU */}
                    <a
                      href="https://rad-lokum-ced507.netlify.app/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="shrink-0 min-h-[44px] inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium text-slate-600 hover:text-blue-700 transition-colors whitespace-nowrap cursor-pointer"
                      title="Buka https://rad-lokum-ced507.netlify.app/ di tab baru"
                    >
                      <span>Buka Link Cetak</span>
                      <ExternalLink className="w-3.5 h-3.5 text-slate-500" strokeWidth={1.5} aria-hidden="true" />
                    </a>

                    {activeMappingStage === 'inventory2' && (
                      <button
                        style={{ order: activeMappingStage === 'inventory2' ? -1 : 0 }}
                        type="button"
                        role="tab"
                        aria-selected={dashboardView === 'inventory2'}
                        onClick={() => setDashboardView('inventory2')}
                        data-active={dashboardView === 'inventory2'}
                        className={`shrink-0 min-h-[44px] flex items-center gap-2 px-3 py-2 text-xs sm:text-sm border-b-2 transition-colors whitespace-nowrap ${dashboardView === 'inventory2'
                          ? 'border-blue-600 text-slate-900 font-semibold'
                          : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300 font-medium'
                          }`}
                      >
                        <span>Tahap 2</span>
                        <span className={`font-mono tabular-nums text-xs ${dashboardView === 'inventory2' ? 'text-slate-900' : 'text-slate-500'}`}>
                          {inventory2.length}
                        </span>
                        {activeMappingStage === 'inventory2' && (
                          <span className="px-1.5 py-0.5 rounded border border-blue-200 bg-blue-50 text-blue-700 text-[10px] font-semibold uppercase tracking-wide">
                            Tujuan
                          </span>
                        )}
                      </button>
                    )}
                    {activeMappingStage === 'inventory3' && (
                      <button
                        style={{ order: activeMappingStage === 'inventory3' ? -1 : 0 }}
                        type="button"
                        role="tab"
                        aria-selected={dashboardView === 'inventory3'}
                        onClick={() => setDashboardView('inventory3')}
                        data-active={dashboardView === 'inventory3'}
                        className={`shrink-0 min-h-[44px] flex items-center gap-2 px-3 py-2 text-xs sm:text-sm border-b-2 transition-colors whitespace-nowrap ${dashboardView === 'inventory3'
                          ? 'border-blue-600 text-slate-900 font-semibold'
                          : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300 font-medium'
                          }`}
                      >
                        <span>Tahap 3</span>
                        <span className={`font-mono tabular-nums text-xs ${dashboardView === 'inventory3' ? 'text-slate-900' : 'text-slate-500'}`}>
                          {inventory3.length}
                        </span>
                        {activeMappingStage === 'inventory3' && (
                          <span className="px-1.5 py-0.5 rounded border border-blue-200 bg-blue-50 text-blue-700 text-[10px] font-semibold uppercase tracking-wide">
                            Tujuan
                          </span>
                        )}
                      </button>
                    )}
                    {activeMappingStage === 'inventory4' && (
                      <button
                        style={{ order: activeMappingStage === 'inventory4' ? -1 : 0 }}
                        type="button"
                        role="tab"
                        aria-selected={dashboardView === 'inventory4'}
                        onClick={() => setDashboardView('inventory4')}
                        data-active={dashboardView === 'inventory4'}
                        className={`shrink-0 min-h-[44px] flex items-center gap-2 px-3 py-2 text-xs sm:text-sm border-b-2 transition-colors whitespace-nowrap ${dashboardView === 'inventory4'
                          ? 'border-blue-600 text-slate-900 font-semibold'
                          : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300 font-medium'
                          }`}
                      >
                        <span>Tahap 4</span>
                        <span className={`font-mono tabular-nums text-xs ${dashboardView === 'inventory4' ? 'text-slate-900' : 'text-slate-500'}`}>
                          {inventory4.length}
                        </span>
                        {activeMappingStage === 'inventory4' && (
                          <span className="px-1.5 py-0.5 rounded border border-blue-200 bg-blue-50 text-blue-700 text-[10px] font-semibold uppercase tracking-wide">
                            Tujuan
                          </span>
                        )}
                      </button>
                    )}
                    {activeMappingStage === 'inventory5' && (
                      <button
                        style={{ order: activeMappingStage === 'inventory5' ? -1 : 0 }}
                        type="button"
                        role="tab"
                        aria-selected={dashboardView === 'inventory5'}
                        onClick={() => setDashboardView('inventory5')}
                        data-active={dashboardView === 'inventory5'}
                        className={`shrink-0 min-h-[44px] flex items-center gap-2 px-3 py-2 text-xs sm:text-sm border-b-2 transition-colors whitespace-nowrap ${dashboardView === 'inventory5'
                          ? 'border-blue-600 text-slate-900 font-semibold'
                          : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300 font-medium'
                          }`}
                      >
                        <span>Tahap 5</span>
                        <span className={`font-mono tabular-nums text-xs ${dashboardView === 'inventory5' ? 'text-slate-900' : 'text-slate-500'}`}>
                          {inventory5.length}
                        </span>
                        {activeMappingStage === 'inventory5' && (
                          <span className="px-1.5 py-0.5 rounded border border-blue-200 bg-blue-50 text-blue-700 text-[10px] font-semibold uppercase tracking-wide">
                            Tujuan
                          </span>
                        )}
                      </button>
                    )}
                    {stageSettings.verifications && (
                      <button
                        type="button"
                        role="tab"
                        aria-selected={dashboardView === 'verifications'}
                        onClick={() => setDashboardView('verifications')}
                        data-active={dashboardView === 'verifications'}
                        className={`shrink-0 min-h-[44px] flex items-center gap-2 px-3 py-2 text-xs sm:text-sm border-b-2 transition-colors whitespace-nowrap ${dashboardView === 'verifications'
                          ? 'border-blue-600 text-slate-900 font-semibold'
                          : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300 font-medium'
                          }`}
                      >
                        <span>Verifikasi Staff</span>
                        <span className={`font-mono tabular-nums text-xs ${dashboardView === 'verifications' ? 'text-slate-900' : 'text-slate-500'}`}>
                          {verifications.length}
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-slate-900">
                    {dashboardView === 'all_master'
                      ? 'Master data barang'
                      : dashboardView === 'verifications'
                        ? 'Riwayat verifikasi rak'
                        : dashboardView === 'duplicate_sku'
                          ? 'Duplikat SKU lintas rak'
                          : dashboardView === 'duplicate_shelf'
                            ? 'ID rak sama, SKU berbeda'
                            : dashboardView === 'print_sku'
                              ? 'Antrean cetak label SKU'
                              : 'Inventaris gudang'}
                  </h2>
                  {dashboardView !== 'all_master' && (
                    <div className="relative w-full sm:w-auto">
                      <select
                        aria-label="Urutkan daftar data"
                        value={dashboardSort}
                        onChange={(e: any) => setDashboardSort(e.target.value)}
                        className="appearance-none w-full sm:w-auto min-h-[40px] bg-white text-slate-700 outline-none text-xs font-medium pl-3 pr-8 py-2 rounded-lg cursor-pointer focus:ring-2 focus:ring-blue-600/15 border border-slate-200"
                      >
                        <option value="date">Urutan: Terbaru</option>
                        <option value="rak">Lorong & Area (A-Z)</option>
                        <option value="rak_desc">Lorong & Area (Z-A)</option>
                        <option value="kolom">Kolom (ID Barang)</option>
                        <option value="level">Level (Lantai)</option>
                      </select>
                      <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-slate-500" aria-hidden="true">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
                      </div>
                    </div>
                  )}
                </div>

                {dashboardView === 'all_master' ? (
                  <div className="space-y-3">
                    {filteredMaster.length === 1 && searchQuery.trim() !== '' ? (
                      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="space-y-2 flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono tabular-nums text-xl sm:text-2xl font-semibold text-amber-400 bg-slate-800 px-3 py-1 rounded-md border border-slate-700">
                              {filteredMaster[0].shelfId}
                            </span>
                            <span className="text-xs font-medium text-emerald-300">
                              Cocok tepat
                            </span>
                          </div>
                          <h3 className="text-base sm:text-lg font-medium text-white break-words">
                            {resolveSku(filteredMaster[0].sku)}
                          </h3>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(`${filteredMaster[0].shelfId} - ${resolveSku(filteredMaster[0].sku)}`);
                              addToast('Disalin ke clipboard', 'success');
                            }}
                            className="min-h-[44px] px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-100 font-medium text-xs rounded-lg border border-slate-700 transition-colors"
                          >
                            Salin
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const parts = (filteredMaster[0].shelfId || '').split('-');
                              let idPart = '';
                              let rakPart = '';
                              let kemasanPart = '';
                              if (parts.length >= 3) {
                                idPart = parts[0] || '';
                                rakPart = parts[1] || '';
                                kemasanPart = parts.slice(2).join('-');
                              } else if (parts.length === 2) {
                                idPart = parts[0] || '';
                                rakPart = parts[1] || '';
                                kemasanPart = '';
                              } else {
                                idPart = parts[0] || '';
                                rakPart = '';
                                kemasanPart = '';
                              }
                              const realSku = resolveSku(filteredMaster[0].sku);
                              setMappingForm({
                                id: idPart,
                                rak: rakPart,
                                kemasan: kemasanPart,
                                sku: realSku
                              });
                              setActiveTab('mapping');
                              setSkuSearch(realSku);
                            }}
                            className="min-h-[44px] px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs rounded-lg transition-colors flex items-center gap-1.5"
                          >
                            <Edit3 className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                            <span>Edit pemetaan</span>
                          </button>
                        </div>
                      </div>
                    ) : filteredMaster.length > 0 ? (
                      <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
                        {filteredMaster.map((item) => (
                          <div
                            key={item.id}
                            onClick={() => setSearchQuery(resolveSku(item.sku) || item.shelfId)}
                            className="px-4 py-3 hover:bg-slate-50 transition-colors cursor-pointer flex items-center justify-between gap-3"
                          >
                            <div className="flex-1 min-w-0 flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-4">
                              <span className="font-mono tabular-nums bg-slate-100 text-slate-900 font-medium text-xs px-2.5 py-1 rounded-md border border-slate-200 w-fit sm:w-36 shrink-0">
                                {item.shelfId}
                              </span>
                              <h3 className="text-sm font-medium text-slate-900 leading-snug break-words min-w-0">
                                {resolveSku(item.sku)}
                              </h3>
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                const parts = (item.shelfId || '').split('-');
                                let idPart = '';
                                let rakPart = '';
                                let kemasanPart = '';
                                if (parts.length >= 3) {
                                  idPart = parts[0] || '';
                                  rakPart = parts[1] || '';
                                  kemasanPart = parts.slice(2).join('-');
                                } else if (parts.length === 2) {
                                  idPart = parts[0] || '';
                                  rakPart = parts[1] || '';
                                  kemasanPart = '';
                                } else {
                                  idPart = parts[0] || '';
                                  rakPart = '';
                                  kemasanPart = '';
                                }
                                const realSku = resolveSku(item.sku);
                                setMappingForm({
                                  id: idPart,
                                  rak: rakPart,
                                  kemasan: kemasanPart,
                                  sku: realSku
                                });
                                setActiveTab('mapping');
                                setSkuSearch(realSku);
                              }}
                              className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-500 hover:text-blue-700 rounded-lg hover:bg-slate-100 transition-colors shrink-0"
                              title="Edit Pemetaan"
                              aria-label={`Edit pemetaan ${item.shelfId}`}
                            >
                              <Edit3 className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : null}
                    {filteredMaster.length === 0 && (
                      <div className="bg-white text-center p-8 text-slate-600 font-medium text-xs border border-dashed border-slate-300 rounded-xl">
                        {searchQuery ? `Tidak ada master data yang cocok dengan "${searchQuery}"` : 'Belum ada master data'}
                      </div>
                    )}
                  </div>
                ) : (dashboardView === 'duplicate_sku' || dashboardView === 'duplicate_shelf') ? (() => {
                  const isShelfDupMode = dashboardView === 'duplicate_shelf';
                  const dupList = isShelfDupMode ? filteredDuplicateShelfDashboard : filteredDuplicateDashboard;
                  // Cakupan laporan = tahap aktif saja (Tahap 1 / 2 / 3 / 4 / 5)
                  const stageScopeText = getStageLabel(activeMappingStage);
                  const stageScopeTable = activeMappingStage;

                  if (dupList.length === 0) {
                    return (
                      <div className="bg-white rounded-xl p-10 text-center border border-slate-200">
                        <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto mb-3" strokeWidth={1.5} aria-hidden="true" />
                        <p className="text-slate-900 text-sm font-medium">
                          {isShelfDupMode ? 'Tidak ada ID rak dengan SKU berbeda' : 'Tidak ada duplikat SKU'}
                        </p>
                        <p className="text-slate-500 text-xs mt-1">
                          {searchQuery
                            ? 'Tidak ada data yang sesuai pencarian'
                            : isShelfDupMode
                              ? `Seluruh koordinat rak di ${stageScopeText} hanya memiliki satu SKU`
                              : `Seluruh SKU di ${stageScopeText} berada di lokasi rak yang unik`}
                        </p>
                        <p className="text-slate-500 text-[11px] mt-2 font-mono">
                          Diperiksa: {stageScopeText} (tabel {stageScopeTable})
                        </p>
                      </div>
                    );
                  }

                  return (
                    <div className="space-y-3">
                      <div className="bg-amber-50/70 border border-amber-200/80 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between text-xs gap-2">
                        <span className="text-amber-950 font-medium tabular-nums">
                          Ditemukan <strong className="font-mono font-semibold">{dupList.length}</strong>{' '}
                          {isShelfDupMode ? 'baris dengan koordinat rak sama tetapi SKU berbeda' : 'baris SKU sama di koordinat rak berbeda'}
                        </span>
                        <span className="text-xs font-medium text-amber-900" title={`Diperiksa hanya tabel ${stageScopeTable}`}>
                          {stageScopeText}
                        </span>
                      </div>

                      {/* Tampilan Desktop: Tabel 3 Kolom Utama */}
                      <div className="hidden md:block bg-white rounded-xl border border-slate-200 overflow-x-auto">
                        <table className="w-full text-left text-sm">
                          <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-600">
                              <th className="px-4 py-3 w-1/4">Koordinat rak</th>
                              <th className="px-4 py-3 w-2/5">SKU terisi</th>
                              <th className="px-4 py-3 w-1/4">Penginput</th>
                              <th className="px-4 py-3 text-right w-24">Aksi</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {dupList.slice(0, 100).map((item) => {
                              const historyList = Array.isArray(item.editHistory) ? item.editHistory : [];
                              const lastEdit = historyList.length > 0 ? historyList[0] : null;

                              return (
                                <tr key={`${item._stageTable}-${item.id}`} className="hover:bg-slate-50 transition-colors">
                                  <td className="px-4 py-3 align-top">
                                    <div className="flex flex-col gap-1">
                                      <span className="font-mono tabular-nums font-medium text-xs bg-slate-100 text-slate-900 border border-slate-200 px-2.5 py-1 rounded-md inline-block w-fit">
                                        {item.shelfId}
                                      </span>
                                      <span className="text-xs text-slate-500">
                                        {item._stageLabel}
                                      </span>
                                    </div>
                                  </td>
                                  <td className="px-4 py-3 align-top">
                                    <div className="text-sm font-medium text-slate-900 leading-snug break-words">
                                      {resolveSku(item.sku)}
                                    </div>
                                  </td>
                                  <td className="px-4 py-3 align-top">
                                    <div className="space-y-1">
                                      <div className="text-xs font-mono text-slate-800 break-all">
                                        {item.userEmail || '-'}
                                      </div>
                                      <div className="text-xs text-slate-500 font-mono tabular-nums">
                                        {item.timestamp ? new Intl.DateTimeFormat('id-ID', {
                                          day: '2-digit', month: 'short',
                                          hour: '2-digit', minute: '2-digit'
                                        }).format(new Date(item.timestamp)) : '-'}
                                      </div>
                                      {lastEdit && (
                                        <div className="inline-flex items-center gap-1 text-xs text-emerald-700 font-medium" title={`Sebelumnya diinput oleh: ${lastEdit.previous_user}`}>
                                          <History className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} aria-hidden="true" />
                                          <span>Diedit: {lastEdit.edited_by}</span>
                                        </div>
                                      )}
                                    </div>
                                  </td>
                                  <td className="px-4 py-3 align-top text-right">
                                    <div className="flex items-center justify-end gap-1">
                                      <button
                                        type="button"
                                        onClick={() => openEditDupDashboard(item)}
                                        className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-500 hover:text-blue-700 hover:bg-slate-100 rounded-lg transition-colors"
                                        title="Edit / Revisi Pemetaan"
                                        aria-label={`Edit pemetaan ${item.shelfId}`}
                                      >
                                        <Edit3 className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setIsDeleting(item)}
                                        className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors"
                                        title="Hapus Baris Ini"
                                        aria-label={`Hapus pemetaan ${item.shelfId}`}
                                      >
                                        <Trash2 className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      {/* Tampilan Mobile: Daftar Ledger Rapi */}
                      <div className="md:hidden bg-white rounded-xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
                        {dupList.slice(0, 100).map((item) => {
                          const historyList = Array.isArray(item.editHistory) ? item.editHistory : [];
                          const lastEdit = historyList.length > 0 ? historyList[0] : null;

                          return (
                            <div
                              key={`${item._stageTable}-${item.id}`}
                              className="p-4 hover:bg-slate-50 transition-colors space-y-2"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex-1 min-w-0 space-y-1.5">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="font-mono tabular-nums bg-slate-100 text-slate-900 font-medium text-xs px-2.5 py-0.5 rounded-md border border-slate-200">
                                      {item.shelfId}
                                    </span>
                                    <span className="text-xs text-slate-600">
                                      {item._stageLabel}
                                    </span>
                                  </div>
                                  <h3 className="text-sm font-medium text-slate-900 leading-snug break-words">
                                    {resolveSku(item.sku)}
                                  </h3>
                                </div>

                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => openEditDupDashboard(item)}
                                    className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-500 hover:text-blue-700 rounded-lg hover:bg-slate-100"
                                    title="Edit / Revisi Pemetaan"
                                    aria-label={`Edit pemetaan ${item.shelfId}`}
                                  >
                                    <Edit3 className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setIsDeleting(item)}
                                    className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-500 hover:text-rose-700 rounded-lg hover:bg-rose-50"
                                    title="Hapus Data"
                                    aria-label={`Hapus pemetaan ${item.shelfId}`}
                                  >
                                    <Trash2 className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                                  </button>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center justify-between text-xs text-slate-500 gap-1.5">
                                <span className="font-mono tabular-nums">
                                  {item.timestamp ? new Intl.DateTimeFormat('id-ID', { hour: 'numeric', minute: 'numeric', day: '2-digit', month: 'short' }).format(new Date(item.timestamp)) : '-'}
                                </span>
                                <div className="flex items-center gap-2 flex-wrap">
                                  {lastEdit && (
                                    <span className="inline-flex items-center gap-1 text-xs text-emerald-700 font-medium" title={`Sebelumnya diinput oleh: ${lastEdit.previous_user}`}>
                                      <History className="w-3.5 h-3.5" strokeWidth={1.5} aria-hidden="true" />
                                      <span>Diedit: {lastEdit.edited_by}</span>
                                    </span>
                                  )}
                                  <span className="truncate max-w-[180px] font-mono text-slate-700">
                                    {item.userEmail}
                                  </span>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {dupList.length > 100 && (
                        <p className="text-center text-xs text-slate-600 font-medium py-3 bg-white rounded-xl border border-slate-200 tabular-nums">
                          Menampilkan 100 dari {dupList.length} data terindikasi
                        </p>
                      )}
                    </div>
                  );
                })() : dashboardView === 'print_sku' ? (
                  <div className="space-y-4">
                    {/* Sub-Tab Navigation & Action Toolbar */}
                    <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3 no-print">
                      <div className="flex flex-col gap-3">
                        {/* Sub-Tab: Antrean vs Pilih dari Tahap vs Riwayat */}
                        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto no-scrollbar">
                          <button
                            type="button"
                            onClick={() => setPrintSubTab('queue')}
                            className={`min-h-[40px] shrink-0 px-3 py-2 rounded-md text-xs font-medium transition-colors flex items-center gap-2 ${printSubTab === 'queue'
                              ? 'bg-white text-slate-900 border border-slate-200 font-semibold'
                              : 'text-slate-600 hover:text-slate-900'
                              }`}
                          >
                            <List className="w-4 h-4 text-slate-500" strokeWidth={1.5} aria-hidden="true" />
                            <span>Daftar siap cetak</span>
                            <span className="font-mono tabular-nums text-xs text-slate-500">
                              {printQueue.length}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setPrintSubTab('picker')}
                            className={`min-h-[40px] shrink-0 px-3 py-2 rounded-md text-xs font-medium transition-colors flex items-center gap-2 ${printSubTab === 'picker'
                              ? 'bg-white text-slate-900 border border-slate-200 font-semibold'
                              : 'text-slate-600 hover:text-slate-900'
                              }`}
                          >
                            <Plus className="w-4 h-4 text-slate-500" strokeWidth={1.5} aria-hidden="true" />
                            <span>Pilih dari Tahap 1-5</span>
                            {pickerSelectedIds.size > 0 && (
                              <span className="px-1.5 py-0.5 rounded text-xs font-mono tabular-nums bg-blue-50 text-blue-700 font-medium">
                                {pickerSelectedIds.size} dipilih
                              </span>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => setPrintSubTab('history')}
                            className={`min-h-[40px] shrink-0 px-3 py-2 rounded-md text-xs font-medium transition-colors flex items-center gap-2 ${printSubTab === 'history'
                              ? 'bg-white text-slate-900 border border-slate-200 font-semibold'
                              : 'text-slate-600 hover:text-slate-900'
                              }`}
                          >
                            <History className="w-4 h-4 text-slate-500" strokeWidth={1.5} aria-hidden="true" />
                            <span>Riwayat sesi cetak</span>
                            <span className="font-mono tabular-nums text-xs text-slate-500">
                              {printHistory.length}
                            </span>
                          </button>
                        </div>

                        {/* Action Buttons Toolbar for Print Queue */}
                        {printSubTab === 'queue' && (
                          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setPrintSubTab('picker')}
                              className="col-span-2 sm:col-span-1 min-h-[44px] px-4 py-2 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-lg text-xs font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer"
                            >
                              <Plus className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                              <span>Pilih dari Tahap 1-5</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setShowAddPrintModal(true)}
                              className="min-h-[44px] px-3 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-lg text-xs font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer"
                              title="Input / tempel daftar SKU manual"
                            >
                              <FileText className="w-4 h-4 text-slate-500" strokeWidth={1.5} aria-hidden="true" />
                              <span>Input manual</span>
                            </button>
                            <button
                              type="button"
                              onClick={handleCopyAllPrintText}
                              disabled={filteredPrintQueue.length === 0}
                              className="min-h-[44px] px-3 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-lg text-xs font-medium flex items-center justify-center gap-2 transition-colors disabled:opacity-40 cursor-pointer"
                              title="Salin seluruh data dari semua pagination ke clipboard"
                            >
                              <Copy className="w-4 h-4 text-slate-500" strokeWidth={1.5} aria-hidden="true" />
                              <span>Salin semua</span>
                            </button>
                            <button
                              type="button"
                              onClick={handleExportPrintQueue}
                              disabled={filteredPrintQueue.length === 0}
                              className="min-h-[44px] px-3 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-lg text-xs font-medium flex items-center justify-center gap-2 transition-colors disabled:opacity-40 cursor-pointer"
                              title="Ekspor seluruh data antrean ke Excel"
                            >
                              <Download className="w-4 h-4 text-slate-500" strokeWidth={1.5} aria-hidden="true" />
                              <span>Ekspor Excel</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => window.print()}
                              disabled={filteredPrintQueue.length === 0}
                              className="min-h-[44px] px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-medium flex items-center justify-center gap-2 transition-colors disabled:opacity-40 cursor-pointer"
                              title={`Cetak ${filteredPrintQueue.length} SKU dari seluruh halaman (layout 2 kolom)`}
                            >
                              <Printer className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                              <span>Cetak</span>
                            </button>
                            <a
                              href="https://rad-lokum-ced507.netlify.app/"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-h-[44px] px-3 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-lg text-xs font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer"
                              title="Buka https://rad-lokum-ced507.netlify.app/ di tab baru"
                            >
                              <ExternalLink className="w-4 h-4 text-slate-500" strokeWidth={1.5} aria-hidden="true" />
                              <span>Link cetak</span>
                            </a>
                            <button
                              type="button"
                              onClick={() => setShowResetConfirmModal(true)}
                              disabled={printQueue.length === 0}
                              className="col-span-2 sm:col-span-1 min-h-[44px] px-3 py-2 bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 rounded-lg text-xs font-medium flex items-center justify-center gap-2 transition-colors disabled:opacity-40 cursor-pointer"
                              title="Bersihkan antrean dan arsipkan ke Riwayat Cetak"
                            >
                              <RotateCcw className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                              <span>Reset antrean</span>
                            </button>
                          </div>
                        )}

                        {/* Action Buttons Toolbar for Stage Picker */}
                        {printSubTab === 'picker' && (
                          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2">
                            <button
                              type="button"
                              onClick={handleAddSelectedFromPicker}
                              disabled={pickerSelectedIds.size === 0}
                              className="min-h-[44px] px-4 py-2 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-lg text-xs font-medium flex items-center justify-center gap-2 transition-colors disabled:opacity-40 cursor-pointer"
                            >
                              <Plus className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                              <span>Masukkan {pickerSelectedIds.size > 0 ? `${pickerSelectedIds.size} SKU terpilih` : 'SKU'} ke antrean</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setPrintSubTab('queue')}
                              className="min-h-[44px] px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-medium flex items-center justify-center gap-2 cursor-pointer"
                            >
                              <span>Kembali ke antrean ({printQueue.length})</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* SUB-TAB 1: DAFTAR SIAP CETAK (ANTREAN AKTIF) */}
                    {printSubTab === 'queue' && (
                      filteredPrintQueue.length === 0 ? (
                        <div className="bg-white rounded-xl p-8 sm:p-10 text-center border border-slate-200 space-y-3">
                          <Printer className="w-8 h-8 text-slate-400 mx-auto" strokeWidth={1.5} aria-hidden="true" />
                          <div>
                            <p className="text-slate-900 text-sm font-medium">Antrean cetak kosong</p>
                            <p className="text-slate-500 text-xs mt-1 max-w-md mx-auto">
                              {searchQuery ? 'Tidak ada SKU dalam antrean yang sesuai pencarian' : 'Pilih dari data Tahap 1-5 atau tempel daftar SKU secara manual'}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => setPrintSubTab('picker')}
                              className="min-h-[44px] px-4 py-2 bg-blue-600 text-white rounded-lg text-xs font-medium inline-flex items-center gap-2 hover:bg-blue-700 transition-colors cursor-pointer"
                            >
                              <Plus className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                              <span>Pilih dari Tahap 1-5 ({inventory.length})</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setShowAddPrintModal(true)}
                              className="min-h-[44px] px-4 py-2 bg-white text-slate-700 border border-slate-200 rounded-lg text-xs font-medium inline-flex items-center gap-2 hover:bg-slate-50 transition-colors cursor-pointer"
                            >
                              <FileText className="w-4 h-4 text-slate-500" strokeWidth={1.5} aria-hidden="true" />
                              <span>Input manual</span>
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-3 print-area">
                          {/* Header Banner info */}
                          <div className="bg-white border border-slate-200 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between text-xs gap-2 no-print">
                            <span className="text-slate-600 tabular-nums">
                              Menampilkan <strong className="font-mono font-semibold text-slate-900">{pagedPrintQueue.length}</strong> dari <strong className="font-mono font-semibold text-slate-900">{filteredPrintQueue.length}</strong> SKU siap cetak
                            </span>
                            <span className="text-xs font-medium text-blue-700">
                              Antrean aktif
                            </span>
                          </div>

                          {/* KHUSUS CETAK: SELURUH ANTREAN TERFILTER, SEMUA HALAMAN */}
                          <div className="print-only">
                            <div className="print-header">
                              <span>Antrean Cetak SKU</span>
                              <span>
                                {filteredPrintQueue.length} SKU
                                {searchQuery ? ` · filter "${searchQuery}"` : ''}
                                {' · '}{new Date().toLocaleDateString('id-ID')}
                              </span>
                            </div>
                          </div>
                          <div className="print-only print-grid">
                            <div>
                              <table className="w-full text-left text-sm border-collapse">
                                <thead>
                                  <tr className="border-b border-slate-300 text-xs font-medium text-slate-600">
                                    <th className="px-3 py-2 w-12 text-center">No</th>
                                    <th className="px-3 py-2 w-1/3">Koordinat rak</th>
                                    <th className="px-3 py-2">SKU</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 text-xs">
                                  {allPrintLeftColumn.map((item, idx) => (
                                    <tr key={`print-left-${item.id}`}>
                                      <td className="px-3 py-1.5 text-center font-mono tabular-nums text-slate-500">
                                        {idx + 1}
                                      </td>
                                      <td className="px-3 py-1.5 font-mono tabular-nums">
                                        {item.shelf_id || '-'}
                                      </td>
                                      <td className="px-3 py-1.5 font-medium break-words">{item.sku}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                            <div>
                              <table className="w-full text-left text-sm border-collapse">
                                <thead>
                                  <tr className="border-b border-slate-300 text-xs font-medium text-slate-600">
                                    <th className="px-3 py-2 w-12 text-center">No</th>
                                    <th className="px-3 py-2 w-1/3">Koordinat rak</th>
                                    <th className="px-3 py-2">SKU</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 text-xs">
                                  {allPrintRightColumn.map((item, idx) => (
                                    <tr key={`print-right-${item.id}`}>
                                      <td className="px-3 py-1.5 text-center font-mono tabular-nums text-slate-500">
                                        {allPrintLeftColumn.length + idx + 1}
                                      </td>
                                      <td className="px-3 py-1.5 font-mono tabular-nums">
                                        {item.shelf_id || '-'}
                                      </td>
                                      <td className="px-3 py-1.5 font-medium break-words">{item.sku}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </div>

                          {/* DESKTOP VIEW: TABEL 2 KOLOM (KIRI & KANAN) */}
                          <div className="hidden md:grid md:grid-cols-2 gap-4 screen-only">
                            {/* Tabel Kolom Kiri */}
                            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                              <table className="w-full text-left text-sm border-collapse">
                                <thead>
                                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-600">
                                    <th className="px-3 py-2.5 w-12 text-center">No</th>
                                    <th className="px-3 py-2.5 w-1/3">Koordinat rak</th>
                                    <th className="px-3 py-2.5">SKU</th>
                                    <th className="px-2 py-2.5 w-12 text-center no-print">Aksi</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 text-xs">
                                  {leftColumnQueue.map((item, idx) => {
                                    const realIdx = (safePrintPage - 1) * printPageSize + idx + 1;
                                    return (
                                      <tr key={item.id} className="hover:bg-slate-50 transition-colors">
                                        <td className="px-3 py-2.5 text-center font-mono tabular-nums text-slate-500">
                                          {realIdx}
                                        </td>
                                        <td className="px-3 py-2.5 align-middle">
                                          <span className="font-mono tabular-nums font-medium text-xs bg-slate-100 text-slate-900 border border-slate-200 px-2 py-0.5 rounded-md inline-block">
                                            {item.shelf_id || '-'}
                                          </span>
                                        </td>
                                        <td className="px-3 py-2.5 align-middle font-medium text-slate-900 break-words">
                                          {item.sku}
                                        </td>
                                        <td className="px-2 py-2 text-center align-middle no-print">
                                          <button
                                            type="button"
                                            onClick={() => handleDeletePrintQueueItem(item.id)}
                                            className="w-8 h-8 inline-flex items-center justify-center text-slate-400 hover:text-rose-700 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                                            title="Hapus dari antrean cetak"
                                            aria-label={`Hapus ${item.sku} dari antrean cetak`}
                                          >
                                            <Trash2 className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                                          </button>
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>

                            {/* Tabel Kolom Kanan */}
                            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                              <table className="w-full text-left text-sm border-collapse">
                                <thead>
                                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-600">
                                    <th className="px-3 py-2.5 w-12 text-center">No</th>
                                    <th className="px-3 py-2.5 w-1/3">Koordinat rak</th>
                                    <th className="px-3 py-2.5">SKU</th>
                                    <th className="px-2 py-2.5 w-12 text-center no-print">Aksi</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 text-xs">
                                  {rightColumnQueue.map((item, idx) => {
                                    const realIdx = (safePrintPage - 1) * printPageSize + leftColumnQueue.length + idx + 1;
                                    return (
                                      <tr key={item.id} className="hover:bg-slate-50 transition-colors">
                                        <td className="px-3 py-2.5 text-center font-mono tabular-nums text-slate-500">
                                          {realIdx}
                                        </td>
                                        <td className="px-3 py-2.5 align-middle">
                                          <span className="font-mono tabular-nums font-medium text-xs bg-slate-100 text-slate-900 border border-slate-200 px-2 py-0.5 rounded-md inline-block">
                                            {item.shelf_id || '-'}
                                          </span>
                                        </td>
                                        <td className="px-3 py-2.5 align-middle font-medium text-slate-900 break-words">
                                          {item.sku}
                                        </td>
                                        <td className="px-2 py-2 text-center align-middle no-print">
                                          <button
                                            type="button"
                                            onClick={() => handleDeletePrintQueueItem(item.id)}
                                            className="w-8 h-8 inline-flex items-center justify-center text-slate-400 hover:text-rose-700 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                                            title="Hapus dari antrean cetak"
                                            aria-label={`Hapus ${item.sku} dari antrean cetak`}
                                          >
                                            <Trash2 className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                                          </button>
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>
                          </div>

                          {/* MOBILE VIEW: TABEL 1 KOLOM BERSIH */}
                          <div className="md:hidden bg-white rounded-xl border border-slate-200 overflow-hidden no-print">
                            <table className="w-full text-left text-xs">
                              <thead>
                                <tr className="bg-slate-50 border-b border-slate-200 font-medium text-slate-600">
                                  <th className="px-3 py-2.5 w-10 text-center">No</th>
                                  <th className="px-3 py-2.5 w-24">Rak</th>
                                  <th className="px-3 py-2.5">SKU</th>
                                  <th className="px-2 py-2.5 w-11 text-center"><span className="sr-only">Aksi</span></th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {pagedPrintQueue.map((item, idx) => {
                                  const realIdx = (safePrintPage - 1) * printPageSize + idx + 1;
                                  return (
                                    <tr key={item.id} className="hover:bg-slate-50">
                                      <td className="px-3 py-2.5 text-center font-mono tabular-nums text-slate-500 align-middle">
                                        {realIdx}
                                      </td>
                                      <td className="px-3 py-2.5 align-middle">
                                        <span className="font-mono tabular-nums font-medium text-xs bg-slate-100 text-slate-900 border border-slate-200 px-2 py-0.5 rounded-md inline-block">
                                          {item.shelf_id || '-'}
                                        </span>
                                      </td>
                                      <td className="px-3 py-2.5 align-middle font-medium text-slate-900 break-words">
                                        {item.sku}
                                      </td>
                                      <td className="px-1 py-1.5 text-center align-middle">
                                        <button
                                          type="button"
                                          onClick={() => handleDeletePrintQueueItem(item.id)}
                                          aria-label={`Hapus ${item.sku} dari antrean cetak`}
                                          className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg cursor-pointer"
                                        >
                                          <Trash2 className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                                        </button>
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>

                          {/* PAGINATION TOOLBAR */}
                          {(totalPrintPages > 1 || printPageSize >= 99999) && (
                            <div className="bg-white p-3 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs no-print">
                              <div className="flex flex-wrap items-center gap-2 text-slate-600">
                                <span>Tampilkan</span>
                                <select
                                  aria-label="Jumlah data per halaman"
                                  value={printPageSize}
                                  onChange={(e) => {
                                    setPrintPageSize(Number(e.target.value));
                                    setPrintPage(1);
                                  }}
                                  className="min-h-[44px] border border-slate-200 rounded-lg px-2.5 py-1 text-xs bg-white font-medium text-slate-800"
                                >
                                  <option value={50}>50 per hal</option>
                                  <option value={100}>100 per hal</option>
                                  <option value={200}>200 per hal</option>
                                  <option value={99999}>Tampilkan Semua ({filteredPrintQueue.length})</option>
                                </select>
                                <span className="text-slate-300 hidden sm:inline">|</span>
                                <span className="tabular-nums">
                                  Hal <span className="text-slate-900 font-semibold">{safePrintPage}</span> / <span className="text-slate-900 font-semibold">{totalPrintPages}</span> ({filteredPrintQueue.length} SKU)
                                </span>
                              </div>

                              <div className="flex items-center justify-center sm:justify-end gap-2 tabular-nums">
                                <button
                                  type="button"
                                  disabled={safePrintPage <= 1}
                                  onClick={() => setPrintPage(1)}
                                  className="min-w-[44px] min-h-[44px] px-2.5 py-1 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40 font-medium text-xs transition-colors cursor-pointer"
                                  title="Halaman pertama"
                                  aria-label="Halaman pertama"
                                >
                                  «
                                </button>
                                <button
                                  type="button"
                                  disabled={safePrintPage <= 1}
                                  onClick={() => setPrintPage(p => Math.max(1, p - 1))}
                                  className="min-h-[44px] px-3 py-1 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40 font-medium text-xs transition-colors cursor-pointer"
                                  title="Halaman sebelumnya"
                                >
                                  ‹ Prev
                                </button>
                                <span className="px-2.5 py-1.5 font-mono font-medium text-slate-800 bg-slate-100 rounded-md tabular-nums">
                                  {safePrintPage} / {totalPrintPages}
                                </span>
                                <button
                                  type="button"
                                  disabled={safePrintPage >= totalPrintPages}
                                  onClick={() => setPrintPage(p => Math.min(totalPrintPages, p + 1))}
                                  className="min-h-[44px] px-3 py-1 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40 font-medium text-xs transition-colors cursor-pointer"
                                  title="Halaman selanjutnya"
                                >
                                  Next ›
                                </button>
                                <button
                                  type="button"
                                  disabled={safePrintPage >= totalPrintPages}
                                  onClick={() => setPrintPage(totalPrintPages)}
                                  className="min-w-[44px] min-h-[44px] px-2.5 py-1 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40 font-medium text-xs transition-colors cursor-pointer"
                                  title="Halaman terakhir"
                                  aria-label="Halaman terakhir"
                                >
                                  »
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )
                    )}

                    {/* SUB-TAB 2: PILIH DARI DATA TAHAP (PILIH SATU PER SATU DARI TAHAP 1, 2, DST) */}
                    {printSubTab === 'picker' && (
                      <div className="space-y-3">
                        {/* Filter Tahap & Live Search Bar */}
                        <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            {/* Tahap Selector */}
                            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
                              <span className="px-2 py-1 text-xs text-slate-600 whitespace-nowrap">
                                {pickerStage === activeMappingStage
                                  ? `Mengikuti tahap aktif (${getStageLabel(activeMappingStage)})`
                                  : `Tahap aktif admin: ${getStageLabel(activeMappingStage)}`}
                              </span>
                              {pickerStage !== activeMappingStage && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    pickerStageManualRef.current = false;
                                    setPickerStage(activeMappingStage);
                                    setPickerPage(1);
                                  }}
                                  className="min-h-[44px] px-2.5 py-1 rounded-md text-xs font-medium text-blue-700 bg-white border border-blue-200 hover:bg-blue-50 transition-colors cursor-pointer"
                                >
                                  Ikuti tahap aktif
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handlePickStage('inventory')}
                                className={`min-h-[40px] px-3 py-1.5 rounded-md text-xs font-medium transition-colors flex items-center gap-2 cursor-pointer ${pickerStage === 'inventory' ? 'bg-white text-slate-900 font-semibold border border-slate-200' : 'text-slate-600 hover:text-slate-900'
                                  }`}
                              >
                                <span>Tahap 1</span>
                                <span className={`font-mono text-xs tabular-nums ${pickerStage === 'inventory' ? 'text-blue-600' : 'text-slate-500'}`}>
                                  {inventory.length}
                                </span>
                              </button>

                              {inventory2.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => handlePickStage('inventory2')}
                                  className={`min-h-[40px] px-3 py-1.5 rounded-md text-xs font-medium transition-colors flex items-center gap-2 cursor-pointer ${pickerStage === 'inventory2' ? 'bg-white text-slate-900 font-semibold border border-slate-200' : 'text-slate-600 hover:text-slate-900'
                                    }`}
                                >
                                  <span>Tahap 2</span>
                                  <span className={`font-mono text-xs tabular-nums ${pickerStage === 'inventory2' ? 'text-blue-600' : 'text-slate-500'}`}>
                                    {inventory2.length}
                                  </span>
                                </button>
                              )}

                              {inventory3.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => handlePickStage('inventory3')}
                                  className={`min-h-[40px] px-3 py-1.5 rounded-md text-xs font-medium transition-colors flex items-center gap-2 cursor-pointer ${pickerStage === 'inventory3' ? 'bg-white text-slate-900 font-semibold border border-slate-200' : 'text-slate-600 hover:text-slate-900'
                                    }`}
                                >
                                  <span>Tahap 3</span>
                                  <span className={`font-mono text-xs tabular-nums ${pickerStage === 'inventory3' ? 'text-blue-600' : 'text-slate-500'}`}>
                                    {inventory3.length}
                                  </span>
                                </button>
                              )}

                              {inventory4.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => handlePickStage('inventory4')}
                                  className={`min-h-[40px] px-3 py-1.5 rounded-md text-xs font-medium transition-colors flex items-center gap-2 cursor-pointer ${pickerStage === 'inventory4' ? 'bg-white text-slate-900 font-semibold border border-slate-200' : 'text-slate-600 hover:text-slate-900'
                                    }`}
                                >
                                  <span>Tahap 4</span>
                                  <span className={`font-mono text-xs tabular-nums ${pickerStage === 'inventory4' ? 'text-blue-600' : 'text-slate-500'}`}>
                                    {inventory4.length}
                                  </span>
                                </button>
                              )}

                              {inventory5.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => handlePickStage('inventory5')}
                                  className={`min-h-[40px] px-3 py-1.5 rounded-md text-xs font-medium transition-colors flex items-center gap-2 cursor-pointer ${pickerStage === 'inventory5' ? 'bg-white text-slate-900 font-semibold border border-slate-200' : 'text-slate-600 hover:text-slate-900'
                                    }`}
                                >
                                  <span>Tahap 5</span>
                                  <span className={`font-mono text-xs tabular-nums ${pickerStage === 'inventory5' ? 'text-blue-600' : 'text-slate-500'}`}>
                                    {inventory5.length}
                                  </span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => handlePickStage('all')}
                                className={`min-h-[40px] px-3 py-1.5 rounded-md text-xs font-medium transition-colors flex items-center gap-2 cursor-pointer ${pickerStage === 'all' ? 'bg-white text-slate-900 font-semibold border border-slate-200' : 'text-slate-600 hover:text-slate-900'
                                  }`}
                              >
                                <span>Semua Tahap</span>
                                <span className={`font-mono text-xs tabular-nums ${pickerStage === 'all' ? 'text-blue-600' : 'text-slate-500'}`}>
                                  {inventory.length + inventory2.length + inventory3.length + inventory4.length + inventory5.length}
                                </span>
                              </button>
                            </div>

                            {/* Quick Live Search Bar */}
                            <div className="relative w-full sm:w-72 shrink-0">
                              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" strokeWidth={1.5} aria-hidden="true" />
                              <input
                                type="text"
                                aria-label="Cari SKU atau Rak untuk dicetak"
                                value={pickerSearch}
                                onChange={(e) => {
                                  setPickerSearch(e.target.value);
                                  setPickerPage(1);
                                }}
                                placeholder="Cari SKU atau kode rak"
                                className="w-full min-h-[44px] pl-9 pr-10 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition-colors"
                              />
                              {pickerSearch && (
                                <button
                                  type="button"
                                  aria-label="Hapus pencarian picker"
                                  onClick={() => { setPickerSearch(''); setPickerPage(1); }}
                                  className="min-w-[40px] min-h-[40px] flex items-center justify-center absolute right-1 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800 cursor-pointer"
                                >
                                  <X className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Selection status and bulk action */}
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 text-xs">
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={handleSelectAllFilteredPicker}
                                disabled={filteredPickerItems.length === 0}
                                className="min-h-[44px] px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-medium rounded-lg text-xs transition-colors disabled:opacity-40 cursor-pointer"
                              >
                                {isAllFilteredSelected
                                  ? `Batal Pilih Semua (${filteredPickerItems.length})`
                                  : `Pilih Semua Hasil (${filteredPickerItems.length})`}
                              </button>
                              <button
                                type="button"
                                onClick={handleSelectAllCurrentPickerPage}
                                disabled={pagedPickerItems.length === 0}
                                className="min-h-[44px] px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium rounded-lg text-xs transition-colors disabled:opacity-40 cursor-pointer"
                              >
                                {pagedAllSelected ? 'Batal Pilih Halaman Ini' : `Pilih Halaman Ini (${pagedPickerItems.length})`}
                              </button>
                              {pickerSelectedIds.size > 0 && (
                                <button
                                  type="button"
                                  onClick={handleClearPickerSelection}
                                  className="min-h-[44px] px-2.5 py-1.5 text-slate-600 hover:text-rose-700 text-xs font-medium underline cursor-pointer"
                                >
                                  Kosongkan Pilihan ({pickerSelectedIds.size})
                                </button>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-600 tabular-nums">
                              <span>
                                <span className="text-slate-900 font-semibold">{selectedFilteredCount}</span> dari{' '}
                                <span className="text-slate-900 font-semibold">{filteredPickerItems.length}</span> hasil filter terpilih
                              </span>
                              {totalPickerPages > 1 && (
                                <span>
                                  Tersebar di <span className="text-slate-900 font-semibold">{totalPickerPages}</span> halaman
                                </span>
                              )}
                              {pickerSelectedIds.size !== selectedFilteredCount && (
                                <span>
                                  Total pilihan: <span className="text-slate-900 font-semibold">{pickerSelectedIds.size}</span> SKU
                                </span>
                              )}
                            </div>

                            {pickerSelectedIds.size > 0 && (
                              <button
                                type="button"
                                onClick={handleAddSelectedFromPicker}
                                className="w-full sm:w-auto min-h-[44px] px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
                              >
                                <Plus className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                                <span>Masukkan {pickerSelectedIds.size} SKU Terpilih ke Antrean Cetak</span>
                              </button>
                            )}
                          </div>
                          {pickerSelectedIds.size > 0 && (
                            <p className="text-xs text-slate-500">
                              Pilihan disimpan saat Anda berpindah halaman atau berganti tahap.
                            </p>
                          )}
                        </div>

                        {/* MOBILE VIEW: Daftar Picker (Tanpa Horizontal Overflow) */}
                        <div className="md:hidden">
                          {pagedPickerItems.length === 0 ? (
                            <div className="bg-white rounded-xl border border-dashed border-slate-300 p-8 text-center text-slate-600 text-xs font-medium">
                              Tidak ada data yang sesuai pencarian "{pickerSearch}"
                            </div>
                          ) : (
                            <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
                              {pagedPickerItems.map((item, idx) => {
                                const realIdx = (safePickerPage - 1) * pickerPageSize + idx + 1;
                                const isChecked = pickerSelectedIds.has(item.id);
                                const isAlreadyInQueue = printQueueSkuSet.has((item.sku || '').toLowerCase().trim());

                                return (
                                  <div
                                    key={item.id}
                                    className={`p-3 transition-colors space-y-2 ${isChecked
                                      ? 'bg-blue-50/70'
                                      : isAlreadyInQueue
                                        ? 'bg-slate-50/80'
                                        : 'bg-white'
                                      }`}
                                  >
                                    <div className="flex items-start gap-2">
                                      <label className="min-w-[44px] min-h-[44px] -ml-2 -mt-1.5 flex items-center justify-center shrink-0 cursor-pointer">
                                        <input
                                          type="checkbox"
                                          aria-label={`Pilih ${item.sku}`}
                                          checked={isChecked}
                                          onChange={() => handleTogglePickerSelect(item.id)}
                                          className="w-5 h-5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                                        />
                                      </label>
                                      <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-2 flex-wrap mb-1">
                                          <span className="font-mono text-xs text-slate-400 tabular-nums">#{realIdx}</span>
                                          <span className="font-mono font-semibold text-xs bg-slate-100 text-slate-900 border border-slate-200 px-2 py-0.5 rounded-md tabular-nums">
                                            {item.shelf_id}
                                          </span>
                                          <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-slate-50 text-slate-600 border border-slate-200">
                                            {item.stage}
                                          </span>
                                        </div>
                                        <p className="text-sm font-semibold text-slate-900 break-words leading-snug">
                                          {item.sku}
                                        </p>
                                      </div>
                                    </div>
                                    <div className="flex justify-end pl-9">
                                      {isAlreadyInQueue ? (
                                        <span className="min-h-[36px] inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-lg">
                                          <CheckCircle2 className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                                          <span>Sudah di Antrean</span>
                                        </span>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() => handleAddSingleFromPicker(item)}
                                          className="w-full min-h-[44px] px-3 py-2 bg-white hover:bg-blue-50 text-blue-700 border border-blue-200 font-medium text-xs rounded-lg transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                                        >
                                          <Plus className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                                          <span>Pilih Cetak</span>
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        {/* DESKTOP VIEW: Tabel Data Tahap untuk Dipilih */}
                        <div className="hidden md:block bg-white rounded-xl border border-slate-200 overflow-x-auto">
                          <table className="w-full text-left text-xs border-collapse">
                            <thead>
                              <tr className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600 text-xs">
                                <th className="px-3 py-2.5 w-10 text-center">
                                  <input
                                    type="checkbox"
                                    ref={pickerSelectAllRef}
                                    aria-label={`Pilih semua ${filteredPickerItems.length} hasil pencarian dari seluruh halaman`}
                                    title={`Pilih semua ${filteredPickerItems.length} hasil pencarian dari seluruh halaman`}
                                    checked={isAllFilteredSelected}
                                    onChange={handleSelectAllFilteredPicker}
                                    className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                                  />
                                </th>
                                <th className="px-3 py-2.5 w-12 text-center">No</th>
                                <th className="px-3 py-2.5 w-36 sm:w-44">Koordinat Rak</th>
                                <th className="px-3 py-2.5">SKU Terisi</th>
                                <th className="px-3 py-2.5 w-24">Tahap</th>
                                <th className="px-3 py-2.5 w-36 text-center">Aksi</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {pagedPickerItems.length === 0 ? (
                                <tr>
                                  <td colSpan={6} className="px-4 py-10 text-center text-slate-600 font-medium">
                                    Tidak ada data yang sesuai pencarian "{pickerSearch}"
                                  </td>
                                </tr>
                              ) : (
                                pagedPickerItems.map((item, idx) => {
                                  const realIdx = (safePickerPage - 1) * pickerPageSize + idx + 1;
                                  const isChecked = pickerSelectedIds.has(item.id);
                                  const isAlreadyInQueue = printQueueSkuSet.has((item.sku || '').toLowerCase().trim());

                                  return (
                                    <tr
                                      key={item.id}
                                      className={`transition-colors ${isChecked
                                        ? 'bg-blue-50/70'
                                        : isAlreadyInQueue
                                          ? 'bg-slate-50/70'
                                          : 'hover:bg-slate-50/70'
                                        }`}
                                    >
                                      <td className="px-3 py-2.5 text-center">
                                        <input
                                          type="checkbox"
                                          aria-label={`Pilih ${item.sku}`}
                                          checked={isChecked}
                                          onChange={() => handleTogglePickerSelect(item.id)}
                                          className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                                        />
                                      </td>
                                      <td className="px-3 py-2.5 text-center font-mono text-slate-500 tabular-nums">
                                        {realIdx}
                                      </td>
                                      <td className="px-3 py-2.5 align-middle">
                                        <span className="font-mono font-semibold text-xs bg-slate-100 text-slate-900 border border-slate-200 px-2 py-0.5 rounded-md inline-block tabular-nums">
                                          {item.shelf_id}
                                        </span>
                                      </td>
                                      <td className="px-3 py-2.5 align-middle font-medium text-slate-900 break-words">
                                        {item.sku}
                                      </td>
                                      <td className="px-3 py-2.5 align-middle">
                                        <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-slate-50 text-slate-600 border border-slate-200">
                                          {item.stage}
                                        </span>
                                      </td>
                                      <td className="px-3 py-2.5 text-center align-middle">
                                        {isAlreadyInQueue ? (
                                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg">
                                            <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.5} aria-hidden="true" />
                                            <span>Di Antrean</span>
                                          </span>
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={() => handleAddSingleFromPicker(item)}
                                            className="min-h-[36px] px-3 py-1 bg-white hover:bg-blue-50 text-blue-700 border border-blue-200 hover:border-blue-300 font-medium text-xs rounded-lg transition-colors flex items-center justify-center gap-1.5 mx-auto cursor-pointer"
                                            title="Tambahkan SKU ini ke antrean cetak"
                                          >
                                            <Plus className="w-3.5 h-3.5" strokeWidth={1.5} aria-hidden="true" />
                                            <span>Pilih Cetak</span>
                                          </button>
                                        )}
                                      </td>
                                    </tr>
                                  );
                                })
                              )}
                            </tbody>
                          </table>
                        </div>

                        {/* Pagination for Picker */}
                        {(filteredPickerItems.length > 25 || pickerPageSize >= 99999) && (
                          <div className="bg-white p-3 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                            <div className="flex flex-wrap items-center gap-2 text-slate-600">
                              <span>Tampilkan</span>
                              <select
                                aria-label="Jumlah data picker per halaman"
                                value={pickerPageSize}
                                onChange={(e) => {
                                  setPickerPageSize(Number(e.target.value));
                                  setPickerPage(1);
                                }}
                                className="min-h-[44px] border border-slate-200 rounded-lg px-2.5 py-1 text-xs bg-white font-medium text-slate-800"
                              >
                                <option value={25}>25 per hal</option>
                                <option value={50}>50 per hal</option>
                                <option value={100}>100 per hal</option>
                                <option value={200}>200 per hal</option>
                                <option value={99999}>Tampilkan Semua ({filteredPickerItems.length})</option>
                              </select>
                              <span className="text-slate-300 hidden sm:inline">|</span>
                              <span className="tabular-nums">
                                Hal <span className="text-slate-900 font-semibold">{safePickerPage}</span> / <span className="text-slate-900 font-semibold">{totalPickerPages}</span> ({filteredPickerItems.length} SKU)
                              </span>
                            </div>

                            <div className="flex items-center justify-center sm:justify-end gap-2 tabular-nums">
                              <button
                                type="button"
                                disabled={safePickerPage <= 1}
                                onClick={() => setPickerPage(1)}
                                aria-label="Halaman pertama"
                                className="min-w-[44px] min-h-[44px] px-2.5 py-1 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40 font-medium text-xs transition-colors cursor-pointer"
                              >
                                «
                              </button>
                              <button
                                type="button"
                                disabled={safePickerPage <= 1}
                                onClick={() => setPickerPage(p => Math.max(1, p - 1))}
                                className="min-h-[44px] px-3 py-1 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40 font-medium text-xs transition-colors cursor-pointer"
                              >
                                ‹ Prev
                              </button>
                              <span className="px-2.5 py-1.5 font-mono font-medium text-slate-800 bg-slate-100 rounded-md tabular-nums">
                                {safePickerPage} / {totalPickerPages}
                              </span>
                              <button
                                type="button"
                                disabled={safePickerPage >= totalPickerPages}
                                onClick={() => setPickerPage(p => Math.min(totalPickerPages, p + 1))}
                                className="min-h-[44px] px-3 py-1 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40 font-medium text-xs transition-colors cursor-pointer"
                              >
                                Next ›
                              </button>
                              <button
                                type="button"
                                disabled={safePickerPage >= totalPickerPages}
                                onClick={() => setPickerPage(totalPickerPages)}
                                aria-label="Halaman terakhir"
                                className="min-w-[44px] min-h-[44px] px-2.5 py-1 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40 font-medium text-xs transition-colors cursor-pointer"
                              >
                                »
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                    {printSubTab === 'history' && (
                      printHistory.length === 0 ? (
                        <div className="bg-white rounded-xl p-10 text-center border border-dashed border-slate-300 space-y-2">
                          <History className="w-8 h-8 text-slate-400 mx-auto" strokeWidth={1.5} aria-hidden="true" />
                          <p className="text-slate-900 text-sm font-semibold">Belum Ada Riwayat Cetak</p>
                          <p className="text-slate-500 text-xs max-w-md mx-auto">
                            Saat antrean direset, daftar cetak tersimpan otomatis lengkap dengan tanggal dan waktu cetak
                          </p>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="text-slate-700 tabular-nums">
                              Tersimpan <span className="font-mono font-semibold text-slate-900">{printHistory.length}</span> sesi riwayat cetak
                            </span>
                            <span className="text-xs text-slate-500">
                              Dapat dipulihkan ke antrean aktif kapan saja
                            </span>
                          </div>

                          <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
                            {printHistory.map((session) => (
                              <div
                                key={session.id}
                                className="p-4 hover:bg-slate-50/70 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                              >
                                <div className="space-y-1 min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <h4 className="font-semibold text-sm text-slate-900">{session.title}</h4>
                                    <span className="font-mono text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200 px-2 py-0.5 rounded-md tabular-nums">
                                      {session.total_items} SKU
                                    </span>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 tabular-nums">
                                    <span className="flex items-center gap-1 font-mono">
                                      <Clock className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.5} aria-hidden="true" />
                                      {new Date(session.created_at).toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                                    </span>
                                    {session.created_by && (
                                      <span className="truncate max-w-[200px] font-mono text-slate-500">
                                        Oleh: {session.created_by}
                                      </span>
                                    )}
                                  </div>
                                </div>

                                <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0 w-full sm:w-auto">
                                  <button
                                    type="button"
                                    onClick={() => setPreviewHistorySession(session)}
                                    className="min-h-[44px] px-3 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-xs font-medium transition-colors cursor-pointer text-center"
                                  >
                                    Lihat Detail
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleRestoreHistoryToQueue(session)}
                                    className="min-h-[44px] px-3 py-2 bg-white hover:bg-blue-50 text-blue-700 border border-blue-200 rounded-lg text-xs font-medium transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                                    title="Muat ulang seluruh SKU dari sesi ini ke antrean aktif untuk dicetak ulang"
                                  >
                                    <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.5} aria-hidden="true" />
                                    <span>Print Ulang</span>
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )
                    )}
                  </div>
                ) : dashboardView === 'verifications' ? (
                  filteredVerifications.length === 0 ? (
                    <div className="bg-white rounded-xl p-10 text-center border border-slate-200">
                      <ShieldCheck className="w-8 h-8 text-slate-400 mx-auto mb-3" strokeWidth={1.5} aria-hidden="true" />
                      <p className="text-slate-600 text-xs font-medium">Tidak ada riwayat verifikasi</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
                        {filteredVerifications.slice(0, 50).map((item) => (
                          <div key={item.id} className="px-4 py-3 hover:bg-slate-50 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div className="flex-1 min-w-0 flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-4">
                              <span className="font-mono tabular-nums bg-emerald-50 text-emerald-800 font-medium text-xs px-2.5 py-1 rounded-md border border-emerald-200 w-fit sm:w-36 shrink-0">
                                {item.shelf_id}
                              </span>
                              <h3 className="text-sm font-medium text-slate-900 leading-snug break-words min-w-0">
                                {resolveSku(item.sku)}
                              </h3>
                            </div>
                            <div className="flex items-center justify-between sm:justify-end gap-3 text-xs text-slate-500 shrink-0">
                              <span className="font-mono tabular-nums">
                                {item.scanned_at ? new Intl.DateTimeFormat('id-ID', { hour: 'numeric', minute: 'numeric', hour12: false, day: '2-digit', month: 'short' }).format(new Date(item.scanned_at)) : 'Baru saja'}
                              </span>
                              <span className="truncate max-w-[150px] font-mono">{item.user_email}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                      {filteredVerifications.length > 50 && (
                        <p className="text-center text-xs text-slate-600 font-medium py-3 bg-white rounded-xl border border-slate-200 tabular-nums">
                          Menampilkan 50 dari {filteredVerifications.length} hasil
                        </p>
                      )}
                    </div>
                  )
                ) : (
                  (dashboardView === 'inventory' ? filteredInventory :
                    dashboardView === 'inventory2' ? filteredInventory2 :
                      dashboardView === 'inventory3' ? filteredInventory3 :
                        dashboardView === 'inventory4' ? filteredInventory4 : filteredInventory5).length === 0 ? (
                    <div className="bg-white rounded-xl p-10 text-center border border-slate-200">
                      <Package className="w-8 h-8 text-slate-400 mx-auto mb-3" strokeWidth={1.5} aria-hidden="true" />
                      <p className="text-slate-600 text-xs font-medium">Tidak ada data inventaris ditemukan</p>
                      <button
                        type="button"
                        onClick={() => setActiveTab('mapping')}
                        className="mt-3 min-h-[44px] px-4 py-2 inline-flex items-center text-blue-700 font-medium text-xs hover:text-blue-800 hover:underline"
                      >
                        Mulai pemetaan
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
                        {(dashboardView === 'inventory' ? filteredInventory :
                          dashboardView === 'inventory2' ? filteredInventory2 :
                            dashboardView === 'inventory3' ? filteredInventory3 :
                              dashboardView === 'inventory4' ? filteredInventory4 : filteredInventory5).slice(0, 50).map((item) => (
                                <div key={item.id} className="px-4 py-3 hover:bg-slate-50 transition-colors flex items-start sm:items-center justify-between gap-3">
                                  <div className="flex-1 min-w-0 flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-4">
                                    <span className="font-mono tabular-nums bg-blue-50/70 text-blue-900 font-medium text-xs px-2.5 py-1 rounded-md border border-blue-200/80 w-fit sm:w-36 shrink-0">
                                      {item.shelfId}
                                    </span>
                                    <div className="min-w-0 flex-1 space-y-1">
                                      <h3 className="text-sm font-medium text-slate-900 leading-snug break-words">
                                        {resolveSku(item.sku)}
                                      </h3>
                                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500">
                                        <span className="font-mono tabular-nums">Qty {item.qty}</span>
                                        <span className="font-mono tabular-nums">
                                          {item.timestamp ? new Intl.DateTimeFormat('id-ID', { hour: 'numeric', minute: 'numeric', hour12: false }).format(new Date(item.timestamp)) : 'Menyinkronkan'}
                                        </span>
                                        <span className="truncate max-w-[180px] font-mono">{item.userEmail}</span>
                                      </div>
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-1 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const parts = (item.shelfId || '').split('-');
                                        let idPart = '';
                                        let rakPart = '';
                                        let kemasanPart = '';
                                        if (parts.length >= 3) {
                                          idPart = parts[0] || '';
                                          rakPart = parts[1] || '';
                                          kemasanPart = parts.slice(2).join('-');
                                        } else if (parts.length === 2) {
                                          idPart = parts[0] || '';
                                          rakPart = parts[1] || '';
                                          kemasanPart = '';
                                        } else {
                                          idPart = parts[0] || '';
                                          rakPart = '';
                                          kemasanPart = '';
                                        }
                                        const realSku = resolveSku(item.sku);
                                        setMappingForm({
                                          id: idPart,
                                          rak: rakPart,
                                          kemasan: kemasanPart,
                                          sku: realSku
                                        });
                                        setActiveTab('mapping');
                                        setSkuSearch(realSku);
                                      }}
                                      className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-500 hover:text-blue-700 rounded-lg hover:bg-slate-100 transition-colors"
                                      title="Edit Pemetaan"
                                      aria-label={`Edit pemetaan ${item.shelfId}`}
                                    >
                                      <Edit3 className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setIsDeleting(item)}
                                      className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-500 hover:text-rose-700 rounded-lg hover:bg-rose-50 transition-colors"
                                      title="Hapus Data"
                                      aria-label={`Hapus pemetaan ${item.shelfId}`}
                                    >
                                      <Trash2 className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                                    </button>
                                  </div>
                                </div>
                              ))}
                      </div>

                      {(dashboardView === 'inventory' ? filteredInventory :
                        dashboardView === 'inventory2' ? filteredInventory2 :
                          dashboardView === 'inventory3' ? filteredInventory3 :
                            dashboardView === 'inventory4' ? filteredInventory4 : filteredInventory5).length > 50 && (
                          <p className="text-center text-xs text-slate-600 font-medium py-3 bg-white rounded-xl border border-slate-200 tabular-nums">
                            Menampilkan 50 dari {(dashboardView === 'inventory' ? filteredInventory : dashboardView === 'inventory2' ? filteredInventory2 : dashboardView === 'inventory3' ? filteredInventory3 : dashboardView === 'inventory4' ? filteredInventory4 : filteredInventory5).length} hasil
                          </p>
                        )}
                    </div>
                  )
                )}
              </motion.div>
            )}

            {activeTab === 'mapping' && (
              <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="space-y-4 pb-20">
                <div className="flex items-center justify-between gap-2 px-0.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <MapPin className="text-blue-600 w-5 h-5 shrink-0" />
                    <h2 className="text-slate-900 font-bold text-base sm:text-lg tracking-tight truncate">Stasiun Pemetaan</h2>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`font-mono text-[10px] sm:text-xs font-bold px-2 py-1 rounded-md border tracking-wide uppercase ${isAutoMapping
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      title={isAutoMapping ? 'ID & Rak terisi otomatis, Kemasan & SKU tetap manual' : 'ID & Rak dipilih manual'}
                    >
                      {isAutoMapping ? 'Otomatis' : 'Manual'}
                    </span>
                    <span className="font-mono text-xs font-semibold px-2.5 py-1 rounded-md bg-blue-50 text-blue-800 border border-blue-200 tabular-nums">
                      Target: {getStageLabel(activeMappingStage)}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 px-0.5">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md border text-[11px] font-bold ${realtimeStatus === 'live'
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : realtimeStatus === 'connecting'
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : 'bg-red-50 text-red-800 border-red-200'
                      }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${realtimeStatus === 'live' ? 'bg-emerald-600' : realtimeStatus === 'connecting' ? 'bg-amber-500' : 'bg-red-600'
                        }`}
                      aria-hidden="true"
                    />
                    {realtimeStatus === 'live' ? 'Tersambung real-time' : realtimeStatus === 'connecting' ? 'Menyambung...' : 'Terputus'}
                  </span>
                  {realtimeStatus !== 'live' && (
                    <span className="text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-1 rounded-md">
                      Sinkronisasi tertunda, target tahap dicek ulang otomatis
                    </span>
                  )}
                </div>

                <form onSubmit={handleSaveMapping} className="space-y-4">
                  <div className="bg-white p-4 sm:p-6 rounded-xl border border-slate-200 shadow-sm space-y-4 relative">
                    {/* Live preview banner */}
                    {computedRackCode && (
                      <div className="bg-slate-900 border border-slate-800 rounded-lg p-3 text-white flex items-center justify-between">
                        <div className="min-w-0">
                          <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 block">Kode Rak Siap Simpan</span>
                          <span className="font-mono text-base sm:text-lg font-bold text-amber-400 tracking-wider truncate block">
                            {computedRackCode}
                          </span>
                        </div>
                        <span className="text-xs font-semibold px-2 py-1 rounded bg-slate-800 text-slate-300 border border-slate-700 shrink-0">
                          {mappingForm.kemasan ? '3 Kolom' : '2 Kolom'}
                        </span>
                      </div>
                    )}

                    {/* Rack Coordinates & SKU Fields (Desktop: 4 Kolom Berjejer, Mobile: 2 Kolom ID+Rak + SKU + Kemasan) */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                          {isAutoMapping ? 'Tahapan Pemetaan (ID & Rak otomatis • SKU & Kemasan manual)' : 'Tahapan Pemetaan (1. ID, 2. Rak, 3. SKU, 4. Kemasan)'}
                        </label>
                        <span className="text-[11px] text-slate-500 font-normal hidden sm:inline">
                          Klik kolom untuk membuka atau mengganti pilihan
                        </span>
                      </div>

                      {isAutoMapping && (
                        <div className="rounded-2xl border-2 border-emerald-300 bg-emerald-50/70 p-3 sm:p-4 space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <RefreshCw className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
                              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-900 truncate">
                                ID &amp; Rak Otomatis
                                <span className="ml-1.5 px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 border border-blue-200 text-[9px] font-mono align-middle">
                                  {getStageLabel(activeMappingStage)}
                                </span>
                              </span>
                            </div>
                            <span
                              title={`Rak terpakai di ${getStageLabel(activeMappingStage)} (tabel ${activeMappingStage})`}
                              className={`text-[10px] font-mono font-bold px-2 py-1 rounded-md border tabular-nums shrink-0 ${autoSlot.isFull
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : 'bg-white text-emerald-800 border-emerald-200'
                                }`}
                            >
                              {autoSlot.usedCount}/{autoSlot.max} terpakai
                            </span>
                          </div>

                          <div className="flex flex-col sm:flex-row gap-2">
                            <div className="flex-1 min-w-0 rounded-xl bg-slate-900 px-3 py-2.5 text-white">
                              <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 block">Slot berikutnya</span>
                              <span
                                className={`font-mono text-xl sm:text-2xl font-black tracking-wider block truncate ${autoSlot.isFull || autoSlot.nextIsUsed ? 'text-rose-400' : 'text-amber-400'
                                  }`}
                              >
                                {autoSlot.isFull ? 'RAK PENUH' : (autoSlot.nextCode || '—')}
                              </span>
                              {!autoSlot.isFull && (
                                <span
                                  className={`text-[10px] font-semibold block truncate ${autoSlot.nextIsUsed ? 'text-rose-300' : 'text-emerald-400'
                                    }`}
                                  title={autoSlot.nextIsUsed ? (autoSlot.nextSku || 'Rak sudah terpakai') : 'Slot kosong, siap dipakai'}
                                >
                                  {autoSlot.nextIsUsed
                                    ? `Sudah terpakai${autoSlot.nextSku ? `: ${autoSlot.nextSku}` : ''}`
                                    : 'Kosong • siap dipakai'}
                                </span>
                              )}
                            </div>
                            <div className="flex sm:flex-col gap-2 shrink-0">
                              <button
                                type="button"
                                disabled={autoSlot.backTo === null}
                                onClick={() => { if (autoSlot.backTo !== null) applyAutoStart(autoSlot.backTo); }}
                                className="flex-1 sm:flex-none min-h-[44px] px-3 rounded-xl bg-white border-2 border-emerald-200 text-emerald-900 font-bold text-xs hover:bg-emerald-100 active:scale-[0.97] transition-all flex items-center justify-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed"
                              >
                                <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                                Mundur
                              </button>
                              <button
                                type="button"
                                disabled={autoSlot.isFull || autoSlot.skipTo === null}
                                onClick={() => { if (autoSlot.skipTo !== null) applyAutoStart(autoSlot.skipTo); }}
                                className="flex-1 sm:flex-none min-h-[44px] px-3 rounded-xl bg-emerald-600 text-white font-bold text-xs hover:bg-emerald-700 active:scale-[0.97] transition-all flex items-center justify-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed"
                              >
                                Lewati
                                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            <div className="col-span-2 sm:col-span-1 space-y-1">
                              <span className="text-[10px] font-bold uppercase tracking-wide text-emerald-900 block">Prefix (ID)</span>
                              <div className="relative">
                                <input
                                  ref={autoPrefixInputRef}
                                  type="text"
                                  value={autoPrefix}
                                  placeholder={`Default: ${autoSlot.prefix}`}
                                  onChange={(e) => { setAutoPrefix(e.target.value.toUpperCase()); applyAutoStart(null); }}
                                  aria-label="Prefix ID rak otomatis"
                                  className={`w-full min-h-[44px] pl-3 ${autoPrefix ? 'pr-10' : 'pr-3'} rounded-xl border-2 border-emerald-200 bg-white font-mono font-bold text-sm text-slate-900 outline-none focus:border-emerald-500`}
                                />
                                {autoPrefix && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setAutoPrefix('');
                                      applyAutoStart(null);
                                      autoPrefixInputRef.current?.focus();
                                    }}
                                    aria-label="Hapus prefix"
                                    title="Hapus prefix"
                                    className="absolute right-0.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full flex items-center justify-center group"
                                  >
                                    <span className="w-6 h-6 rounded-full bg-emerald-200 group-hover:bg-rose-100 group-hover:text-rose-700 text-emerald-900 flex items-center justify-center transition-colors">
                                      <X className="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />
                                    </span>
                                  </button>
                                )}
                              </div>
                              {!autoPrefix && (
                                <span className="text-[10px] font-semibold text-emerald-700 leading-tight block">
                                  Kosong = pakai default {autoSlot.prefix}
                                </span>
                              )}
                            </div>
                            <div className="space-y-1">
                              <span className="text-[10px] font-bold uppercase tracking-wide text-emerald-900 block">Mulai dari</span>
                              <div className="relative">
                                {/* Nilai ditampilkan apa adanya: boleh dikosongkan staf, tidak dipaksa jadi 1 */}
                                <input
                                  ref={autoStartInputRef}
                                  type="text"
                                  inputMode="numeric"
                                  value={autoStartInput}
                                  placeholder={`Mulai dari (${autoSlot.startFrom})`}
                                  onChange={(e) => setAutoStartInput(e.target.value.replace(/[^\d]/g, '').slice(0, 5))}
                                  onBlur={() => {
                                    if (autoStartInput.trim() === '') return;
                                    setAutoStartInput(String(autoSlot.startFrom));
                                  }}
                                  aria-label="Nomor rak mulai"
                                  className={`w-full min-h-[44px] pl-3 ${autoStartInput ? 'pr-10' : 'pr-3'} rounded-xl border-2 border-emerald-200 bg-white font-mono font-bold text-sm text-slate-900 outline-none focus:border-emerald-500 tabular-nums`}
                                />
                                {autoStartInput !== '' && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      applyAutoStart(null);
                                      autoStartInputRef.current?.focus();
                                    }}
                                    aria-label="Hapus nomor mulai"
                                    title="Hapus nomor mulai"
                                    className="absolute right-0.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full flex items-center justify-center group"
                                  >
                                    <span className="w-6 h-6 rounded-full bg-emerald-200 group-hover:bg-rose-100 group-hover:text-rose-700 text-emerald-900 flex items-center justify-center transition-colors">
                                      <X className="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />
                                    </span>
                                  </button>
                                )}
                              </div>
                              {autoStartInput === '' ? (
                                <span className="text-[10px] font-semibold text-emerald-700 leading-tight block">
                                  Kosong = otomatis lewati rak terpakai (mulai {autoSlot.startFrom})
                                </span>
                              ) : (
                                <span
                                  className={`text-[10px] font-semibold leading-tight block ${autoSlot.nextIsUsed ? 'text-rose-600' : 'text-emerald-700'
                                    }`}
                                >
                                  {autoSlot.nextIsUsed
                                    ? `Nomor ${autoSlot.nextNumber} sudah terpakai`
                                    : `Dipakai apa adanya: ${autoSlot.nextCode || '-'}`}
                                </span>
                              )}
                            </div>
                            <div className="space-y-1">
                              <span className="text-[10px] font-bold uppercase tracking-wide text-emerald-900 block">Maks rak</span>
                              <div className="relative">
                                {/* Boleh dikosongkan: kosong = pakai batas default admin (3000), bukan dipaksa jadi 1 */}
                                <input
                                  ref={autoMaxInputRef}
                                  type="text"
                                  inputMode="numeric"
                                  value={autoMaxInput}
                                  placeholder={`Otomatis (${autoMappingConfig.max})`}
                                  onChange={(e) => setAutoMaxInput(e.target.value.replace(/[^\d]/g, '').slice(0, 5))}
                                  onBlur={() => {
                                    if (autoMaxInput.trim() === '') return;
                                    setAutoMaxInput(String(autoSlot.max));
                                  }}
                                  aria-label="Batas maksimal rak per prefix"
                                  className={`w-full min-h-[44px] pl-3 ${autoMaxInput ? 'pr-10' : 'pr-3'} rounded-xl border-2 border-emerald-200 bg-white font-mono font-bold text-sm text-slate-900 outline-none focus:border-emerald-500 tabular-nums`}
                                />
                                {autoMaxInput !== '' && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      applyAutoMax(null);
                                      autoMaxInputRef.current?.focus();
                                    }}
                                    aria-label="Hapus maks rak"
                                    title="Hapus maks rak"
                                    className="absolute right-0.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full flex items-center justify-center group"
                                  >
                                    <span className="w-6 h-6 rounded-full bg-emerald-200 group-hover:bg-rose-100 group-hover:text-rose-700 text-emerald-900 flex items-center justify-center transition-colors">
                                      <X className="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />
                                    </span>
                                  </button>
                                )}
                              </div>
                              {autoMaxInput === '' && (
                                <span className="text-[10px] font-semibold text-emerald-700 leading-tight block">
                                  Kosong = pakai default {autoMappingConfig.max}
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setAutoPrefix(autoMappingConfig.prefix);
                                applyAutoMax(autoMappingConfig.max);
                                applyAutoStart(null);
                              }}
                              className="col-span-2 sm:col-span-1 min-h-[44px] px-3 rounded-xl bg-white border-2 border-emerald-200 text-emerald-900 font-bold text-[11px] hover:bg-emerald-100 active:scale-[0.97] transition-all flex items-center justify-center gap-1"
                            >
                              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                              Reset
                            </button>
                            <div className="col-span-2 sm:col-span-4 flex flex-wrap items-center gap-1.5">
                              <span className="text-[10px] font-bold uppercase tracking-wide text-emerald-900">Maks cepat:</span>
                              {[500, 1000, 3000].map((limit) => (
                                <button
                                  key={limit}
                                  type="button"
                                  onClick={() => applyAutoMax(limit)}
                                  aria-pressed={autoMaxInput !== '' && autoSlot.max === limit}
                                  className={`min-h-[36px] px-3 rounded-lg border-2 font-mono font-bold text-xs tabular-nums transition-all active:scale-[0.97] ${autoMaxInput !== '' && autoSlot.max === limit
                                    ? 'bg-emerald-600 text-white border-emerald-600'
                                    : 'bg-white text-emerald-900 border-emerald-200 hover:bg-emerald-100'
                                    }`}
                                >
                                  {limit}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[10px] font-bold uppercase tracking-wide text-emerald-900">Pindah prefix:</span>
                            {autoMappingConfig.prefixes.map((p) => (
                              <button
                                key={p}
                                type="button"
                                onClick={() => { setAutoPrefix(p.toUpperCase()); applyAutoStart(null); }}
                                className={`min-h-[36px] px-3 rounded-lg border-2 font-mono font-bold text-xs transition-all active:scale-[0.97] ${autoSlot.prefix === p.toUpperCase()
                                  ? 'bg-emerald-600 text-white border-emerald-600'
                                  : 'bg-white text-emerald-900 border-emerald-200 hover:bg-emerald-100'
                                  }`}
                              >
                                {p}
                              </button>
                            ))}
                          </div>

                          {autoSlot.nextIsUsed && !autoSlot.isFull && (
                            <p className="text-[11px] font-semibold text-rose-700 leading-snug rounded-lg bg-rose-50 border border-rose-200 px-2.5 py-2">
                              Nomor {autoSlot.nextNumber} di prefix {autoSlot.prefix} sudah dipakai
                              {autoSlot.nextSku ? ` oleh SKU ${autoSlot.nextSku}` : ''}. Tekan{' '}
                              <span className="font-bold">Lewati</span> untuk pindah ke{' '}
                              {autoSlot.skipTo !== null
                                ? `${autoSlot.prefix}-${formatAutoRackNumber(autoSlot.skipTo, autoSlot.pad)}`
                                : 'slot kosong berikutnya'}
                              , atau ketik nomor lain di kolom Mulai dari.
                            </p>
                          )}

                          <p className="text-[11px] text-emerald-900/80 leading-snug">
                            {autoSlot.isFull
                              ? `Semua ${autoSlot.max} slot ${autoSlot.prefix} sudah terpakai. Ganti prefix ke ${suggestedNextPrefix} untuk melanjutkan penomoran.`
                              : `Bergulir otomatis ${autoSlot.prefix}-${formatAutoRackNumber(autoSlot.startFrom, autoSlot.pad)} sampai ${autoSlot.prefix}-${formatAutoRackNumber(autoSlot.max, autoSlot.pad)}. Setelah ${autoSlot.prefix}-${formatAutoRackNumber(autoSlot.max, autoSlot.pad)} tidak ada lanjutan, jadi pilih prefix lain.`}
                          </p>
                          <p className="text-[10px] text-emerald-900/70 leading-snug">
                            Kolom <span className="font-bold">Mulai dari</span> dan <span className="font-bold">Maks rak</span> boleh
                            dikosongkan (klik ✕): kosong = otomatis pakai pengaturan admin ({autoMappingConfig.start} – {autoMappingConfig.max}).
                            {autoSlot.startFrom > autoMappingConfig.max && (
                              <> Mulai dari <span className="font-bold">{autoSlot.startFrom}</span> melewati batas admin, jadi batasnya ikut naik sampai <span className="font-bold">{autoSlot.max}</span>.</>
                            )}
                            {' '}Rak terpakai dihitung dari <span className="font-bold">tabel {getStageLabel(activeMappingStage)} ({activeMappingStage})</span> saja,
                            jadi data tahap lain tidak ikut tercampur.
                          </p>
                        </div>
                      )}

                      <div className={`grid gap-2.5 sm:gap-3.5 items-end grid-cols-2 ${isAutoMapping ? 'md:grid-cols-2' : 'md:grid-cols-4'}`}>
                        {/* Kolom 1: Kolom ID (mode otomatis: tersembunyi, ID terisi sendiri) */}
                        <div className={`${isAutoMapping ? 'hidden' : ''} space-y-1.5`}>
                          <div className="h-5 flex items-center justify-between text-xs px-0.5">
                            <span className="text-[11px] sm:text-xs font-bold text-slate-600 uppercase tracking-wide truncate">1. ID</span>
                            <span className="text-[10px] font-bold text-rose-600 shrink-0">Wajib</span>
                          </div>
                          <div className="relative">
                            <button
                              type="button"
                              onClick={() => setSelectionMode('id')}
                              className={`w-full h-14 sm:h-16 min-h-[56px] sm:min-h-[64px] px-2 sm:px-3 border-2 rounded-2xl text-center font-mono font-black text-base sm:text-lg outline-none transition-all flex items-center justify-center relative active:scale-[0.98] ${selectionMode === 'id'
                                ? 'ring-2 ring-blue-600 border-blue-600 bg-blue-50 text-blue-900 shadow-sm'
                                : mappingForm.id
                                  ? 'bg-blue-50/80 border-blue-300 text-blue-900 pr-8'
                                  : 'bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100 hover:border-slate-300'
                                }`}
                            >
                              <span className="truncate">{mappingForm.id || 'Pilih ID'}</span>
                            </button>
                            {mappingForm.id && (
                              <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); setMappingForm(p => ({ ...p, id: '' })); }}
                                aria-label="Hapus ID terpilih"
                                className="absolute right-0.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full flex items-center justify-center group"
                                title="Hapus ID"
                              >
                                <span className="w-6 h-6 rounded-full bg-blue-200 group-hover:bg-rose-100 group-hover:text-rose-700 text-blue-900 flex items-center justify-center transition-colors">
                                  <X className="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />
                                </span>
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Kolom 2: Kolom Rak (mode otomatis: tersembunyi, Rak terisi sendiri) */}
                        <div className={`${isAutoMapping ? 'hidden' : ''} space-y-1.5`}>
                          <div className="h-5 flex items-center justify-between text-xs px-0.5">
                            <span className="text-[11px] sm:text-xs font-bold text-slate-600 uppercase tracking-wide truncate">2. Rak</span>
                            <span className="text-[10px] font-bold text-rose-600 shrink-0">Wajib</span>
                          </div>
                          <div className="relative">
                            <button
                              type="button"
                              onClick={() => setSelectionMode('rak')}
                              className={`w-full h-14 sm:h-16 min-h-[56px] sm:min-h-[64px] px-2 sm:px-3 border-2 rounded-2xl text-center font-mono font-black text-base sm:text-lg outline-none transition-all flex items-center justify-center relative active:scale-[0.98] ${selectionMode === 'rak'
                                ? 'ring-2 ring-blue-600 border-blue-600 bg-blue-50 text-blue-900 shadow-sm'
                                : mappingForm.rak
                                  ? 'bg-blue-50/80 border-blue-300 text-blue-900 pr-9'
                                  : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100 hover:border-slate-300'
                                }`}
                            >
                              <span className="truncate">{mappingForm.rak || 'Pilih Rak'}</span>
                            </button>
                            {mappingForm.rak && (
                              <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); setMappingForm(p => ({ ...p, rak: '' })); }}
                                aria-label="Hapus Rak terpilih"
                                className="absolute right-0.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full flex items-center justify-center group"
                                title="Hapus Rak"
                              >
                                <span className="w-6 h-6 rounded-full bg-blue-200 group-hover:bg-rose-100 group-hover:text-rose-700 text-blue-900 flex items-center justify-center transition-colors">
                                  <X className="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />
                                </span>
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Kolom 3: Identifikasi SKU */}
                        <div className="space-y-1.5 col-span-2 md:col-span-1">
                          <div className="h-5 flex items-center justify-between text-xs px-0.5">
                            <span className="text-[11px] sm:text-xs font-bold text-slate-600 uppercase tracking-wide truncate">3. SKU</span>
                            <span className="text-[10px] font-bold text-rose-600 shrink-0">Wajib</span>
                          </div>
                          <div className="relative">
                            <button
                              type="button"
                              onClick={() => setSelectionMode('sku')}
                              className={`w-full h-14 sm:h-16 min-h-[56px] sm:min-h-[64px] px-3 sm:px-4 border-2 rounded-2xl text-left outline-none transition-all flex items-center justify-between relative active:scale-[0.98] ${selectionMode === 'sku'
                                ? 'ring-2 ring-emerald-600 border-emerald-600 bg-emerald-50 text-emerald-950 shadow-sm'
                                : mappingForm.sku
                                  ? 'bg-emerald-50/80 border-emerald-300 text-emerald-900 pr-12'
                                  : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100 hover:border-slate-300'
                                }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0 pr-1">
                                <Package className={`w-5 h-5 shrink-0 ${mappingForm.sku ? 'text-emerald-700' : 'text-slate-500'}`} aria-hidden="true" />
                                <span className={`truncate text-xs sm:text-sm ${mappingForm.sku ? 'font-bold text-slate-900' : 'font-medium text-slate-600'}`}>
                                  {mappingForm.sku || 'Pilih SKU'}
                                </span>
                              </div>
                              <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                            </button>
                            {mappingForm.sku && (
                              <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); setMappingForm(p => ({ ...p, sku: '' })); setSkuSearch(''); }}
                                aria-label="Hapus SKU terpilih"
                                className="absolute right-7 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full flex items-center justify-center group"
                                title="Hapus SKU"
                              >
                                <span className="w-6 h-6 rounded-full bg-emerald-200 group-hover:bg-rose-100 group-hover:text-rose-700 text-emerald-900 flex items-center justify-center transition-colors">
                                  <X className="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />
                                </span>
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Kolom 4: Kolom Kemasan */}
                        <div className="space-y-1.5 col-span-2 md:col-span-1">
                          <div className="h-5 flex items-center justify-between text-xs px-0.5">
                            <span className="text-[11px] sm:text-xs font-bold text-slate-600 uppercase tracking-wide truncate">4. Kemasan</span>
                            <span className="text-[10px] font-bold text-rose-600 shrink-0 ml-1">Wajib</span>
                          </div>
                          <div className="relative">
                            <button
                              type="button"
                              onClick={() => setSelectionMode('kemasan')}
                              className={`w-full h-14 sm:h-16 min-h-[56px] sm:min-h-[64px] px-2 sm:px-3 border-2 rounded-2xl text-center font-mono font-bold text-xs sm:text-sm outline-none transition-all flex items-center justify-center relative active:scale-[0.98] ${selectionMode === 'kemasan'
                                ? 'ring-2 ring-amber-600 border-amber-600 bg-amber-50 text-amber-950 shadow-sm'
                                : mappingForm.kemasan
                                  ? 'bg-amber-50/80 border-amber-400 text-amber-950 pr-9'
                                  : mappingForm.id && mappingForm.rak && mappingForm.sku
                                    ? 'ring-2 ring-amber-500/40 bg-amber-50 border-amber-500 text-amber-950 hover:bg-amber-100/70'
                                    : 'bg-amber-50/50 border-amber-300 text-amber-900 hover:bg-amber-50 hover:border-amber-400'
                                }`}
                            >
                              <span className="truncate max-w-full leading-tight text-xs font-bold">{mappingForm.kemasan || 'Pilih Tipe'}</span>
                            </button>
                            {mappingForm.kemasan && (
                              <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); setMappingForm(p => ({ ...p, kemasan: '' })); }}
                                aria-label="Kosongkan Kemasan terpilih"
                                className="absolute right-0.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full flex items-center justify-center group"
                                title="Kosongkan Kemasan"
                              >
                                <span className="w-6 h-6 rounded-full bg-amber-200 group-hover:bg-rose-100 group-hover:text-rose-700 text-amber-900 flex items-center justify-center transition-colors">
                                  <X className="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />
                                </span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Selection Panel (Desktop: Inline di bawah form, Mobile: Full-screen overlay) */}
                    <AnimatePresence>
                      {selectionMode && (
                        <div className="fixed inset-0 z-[200] md:relative md:inset-auto md:z-auto md:mt-3 bg-white md:rounded-xl border md:border-slate-200 flex flex-col overflow-hidden shadow-xl md:shadow-xs md:min-h-[460px] md:max-h-[600px]">
                          {/* Header Overlays: Khusus Mobile (Dropdown Vertikal Judul & Tutup) */}
                          <div className="flex md:hidden p-3.5 border-b border-slate-200 items-center justify-between bg-white sticky top-0 z-20">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600 shrink-0">
                                {selectionMode === 'sku' ? <Package className="w-4 h-4" /> : <MapPin className="w-4 h-4" />}
                              </div>
                              <div className="min-w-0">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Pilihan Dropdown</span>
                                <h3 className="text-sm font-bold text-slate-900 truncate">
                                  {selectionMode === 'id' && '1. Pilih Kolom ID'}
                                  {selectionMode === 'rak' && '2. Pilih Kolom Rak'}
                                  {selectionMode === 'sku' && '3. Pilih Identifikasi SKU'}
                                  {selectionMode === 'kemasan' && '4. Pilih Kemasan / Tipe'}
                                </h3>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => setSelectionMode(null)}
                              className="min-h-[40px] px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 active:bg-slate-300 text-slate-700 font-bold text-xs rounded-xl flex items-center gap-1.5 transition-colors"
                            >
                              <X className="w-4 h-4" />
                              <span>Tutup</span>
                            </button>
                          </div>

                          {/* Header Overlays: Khusus Desktop (Step Switcher Pills & Tutup) */}
                          <div className="hidden md:flex p-3.5 sm:p-4 border-b border-slate-200 flex-wrap items-center justify-between bg-white sticky top-0 z-10 gap-2">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                                Pilih:
                              </span>
                              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200">
                                <button
                                  type="button"
                                  onClick={() => setSelectionMode('id')}
                                  className={`px-2.5 py-1 text-xs font-bold rounded-md transition-colors ${selectionMode === 'id' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                                    }`}
                                >
                                  1. ID
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setSelectionMode('rak')}
                                  className={`px-2.5 py-1 text-xs font-bold rounded-md transition-colors ${selectionMode === 'rak' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                                    }`}
                                >
                                  2. Rak
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setSelectionMode('sku')}
                                  className={`px-2.5 py-1 text-xs font-bold rounded-md transition-colors ${selectionMode === 'sku' ? 'bg-white text-emerald-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                                    }`}
                                >
                                  3. SKU
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setSelectionMode('kemasan')}
                                  className={`px-2.5 py-1 text-xs font-bold rounded-md transition-colors ${selectionMode === 'kemasan' ? 'bg-white text-amber-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                                    }`}
                                >
                                  4. Kemasan
                                </button>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => setSelectionMode(null)}
                              className="min-h-[38px] px-2.5 py-1 text-xs font-bold text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg flex items-center gap-1 transition-colors"
                              aria-label="Tutup panel pilihan"
                            >
                              <X className="w-4 h-4" />
                              <span className="hidden sm:inline">Tutup</span>
                            </button>
                          </div>

                          {/* Search Bar - Keyboard TIDAK otomatis aktif (tanpa autoFocus) */}
                          <div className="p-3 bg-slate-50 border-b border-slate-200">
                            <div className="relative">
                              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                              <input
                                type="text"
                                value={selectionMode === 'id' ? idSearch :
                                  selectionMode === 'rak' ? rakSearch :
                                    selectionMode === 'kemasan' ? kemasanSearch : skuSearch}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    if (selectionMode === 'sku') {
                                      if (filteredSkus.length > 0) {
                                        const topItem = filteredSkus[0];
                                        const chosenSku = topItem.description?.trim() || topItem.skuCode;
                                        handleSelectSku(chosenSku);
                                      } else if (skuSearch.trim()) {
                                        const resolved = resolveSku(skuSearch.trim());
                                        handleSelectSku(resolved);
                                      }
                                    } else if (selectionMode === 'id' && idSearch.trim()) {
                                      handleSelectId(idSearch.trim().toUpperCase());
                                    } else if (selectionMode === 'rak' && rakSearch.trim()) {
                                      handleSelectRak(rakSearch.trim());
                                    } else if (selectionMode === 'kemasan' && kemasanSearch.trim()) {
                                      handleSelectKemasan(kemasanSearch.trim().toUpperCase());
                                    }
                                  }
                                }}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  if (selectionMode === 'id') setIdSearch(val);
                                  else if (selectionMode === 'rak') setRakSearch(val);
                                  else if (selectionMode === 'kemasan') setKemasanSearch(val);
                                  else setSkuSearch(val);
                                }}
                                placeholder={`Cari atau ketik ${selectionMode === 'sku' ? 'Deskripsi SKU' :
                                  selectionMode === 'id' ? 'Kolom ID (contoh: A1, B2)' :
                                    selectionMode === 'rak' ? 'Kolom Rak (contoh: 01, 02)' : 'Kemasan (contoh: BOX, DRUM, PACK)'}...`}
                                className="w-full min-h-[44px] pl-10 pr-10 py-2 bg-white border border-slate-300 rounded-lg text-sm font-medium outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600"
                              />
                              {(selectionMode === 'id' ? idSearch :
                                selectionMode === 'rak' ? rakSearch :
                                  selectionMode === 'kemasan' ? kemasanSearch : skuSearch) && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (selectionMode === 'id') setIdSearch('');
                                      else if (selectionMode === 'rak') setRakSearch('');
                                      else if (selectionMode === 'kemasan') setKemasanSearch('');
                                      else setSkuSearch('');
                                    }}
                                    className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-400 hover:text-slate-600"
                                    aria-label="Hapus kata kunci"
                                  >
                                    <X className="w-4 h-4" />
                                  </button>
                                )}
                            </div>
                          </div>

                          {/* Quick Type & Freeform Option */}
                          {(selectionMode === 'id' && idSearch.trim()) && (
                            <div className="px-3 py-2 bg-blue-50 border-b border-blue-200 flex items-center justify-between gap-2">
                              <span className="text-xs text-blue-900 font-medium">Gunakan teks yang diketik:</span>
                              <button
                                type="button"
                                onClick={() => handleSelectId(idSearch.trim().toUpperCase())}
                                className="min-h-[44px] bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs px-3.5 py-2 rounded-lg shadow-sm"
                              >
                                Pilih ID "{idSearch.trim().toUpperCase()}"
                              </button>
                            </div>
                          )}

                          {(selectionMode === 'rak' && rakSearch.trim()) && (
                            <div className="px-3 py-2 bg-blue-50 border-b border-blue-200 flex items-center justify-between gap-2">
                              <span className="text-xs text-blue-900 font-medium">Gunakan nomor yang diketik:</span>
                              <button
                                type="button"
                                onClick={() => handleSelectRak(rakSearch.trim())}
                                className="min-h-[44px] bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs px-3.5 py-2 rounded-lg shadow-sm"
                              >
                                Pilih Rak "{rakSearch.trim()}"
                              </button>
                            </div>
                          )}

                          {(selectionMode === 'kemasan' && kemasanSearch.trim()) && (
                            <div className="px-3 py-2 bg-amber-50 border-b border-amber-200 flex items-center justify-between gap-2">
                              <span className="text-xs text-amber-900 font-medium">Gunakan kemasan yang diketik:</span>
                              <button
                                type="button"
                                onClick={() => handleSelectKemasan(kemasanSearch.trim().toUpperCase())}
                                className="min-h-[44px] bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs px-3.5 py-2 rounded-lg shadow-sm"
                              >
                                Pilih Kemasan "{kemasanSearch.trim().toUpperCase()}"
                              </button>
                            </div>
                          )}

                          {(selectionMode === 'sku' && skuSearch.trim()) && (
                            <div className="px-3 py-2 bg-blue-50 border-b border-blue-200 flex items-center justify-between gap-2">
                              <span className="text-xs text-blue-900 font-medium">Gunakan SKU yang diketik:</span>
                              <button
                                type="button"
                                onClick={() => handleSelectSku(resolveSku(skuSearch.trim()))}
                                className="min-h-[44px] bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs px-3.5 py-2 rounded-lg shadow-sm truncate max-w-[200px]"
                              >
                                Pilih SKU "{resolveSku(skuSearch.trim())}"
                              </button>
                            </div>
                          )}

                          {/* List Area */}
                          <div className="flex-1 overflow-y-auto p-3 sm:p-4 pb-20 flex flex-col gap-2">
                            {selectionMode === 'id' && (
                              <div className="space-y-3">
                                {/* Quick Zone Tabs */}
                                <div className="grid grid-cols-3 sm:grid-cols-6 gap-1 bg-slate-100 p-1 rounded-lg">
                                  {(['ALL', 'A', 'B', 'C', 'D', 'E'] as const).map(z => (
                                    <button
                                      key={z}
                                      type="button"
                                      onClick={() => setIdZoneFilter(z)}
                                      className={`min-h-[38px] py-1 px-1 rounded-md text-xs font-semibold transition-colors truncate text-center ${idZoneFilter === z ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                                        }`}
                                    >
                                      {z === 'ALL' ? 'Semua' : `Zona ${z}`}
                                    </button>
                                  ))}
                                </div>

                                {filteredAvailableIds.length > 0 ? (
                                  <div className="space-y-3">
                                    <div className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-8 gap-1.5">
                                      {filteredAvailableIds.slice(0, 160).map(item => (
                                        <button
                                          key={item}
                                          type="button"
                                          onClick={() => handleSelectId(item)}
                                          className={`min-h-[48px] p-2.5 text-center rounded-xl border font-mono font-bold text-sm sm:text-base transition-colors ${getIdZoneStyle(item, mappingForm.id === item)
                                            }`}
                                        >
                                          {item}
                                        </button>
                                      ))}
                                    </div>
                                    {filteredAvailableIds.length > 160 && (
                                      <div className="p-3 bg-slate-50 border border-dashed border-slate-300 rounded-lg text-center text-xs text-slate-500 font-medium">
                                        Menampilkan 160 dari total {filteredAvailableIds.length.toLocaleString('id-ID')} ID. Ketik nomor di kolom pencarian untuk memilih ID hingga 2000.
                                      </div>
                                    )}
                                  </div>
                                ) : (
                                  <div className="p-8 text-center text-slate-500">
                                    <p className="text-xs font-medium">Tidak ada Kolom ID yang cocok.</p>
                                  </div>
                                )}
                              </div>
                            )}

                            {selectionMode === 'rak' && (
                              filteredAvailableRaks.length > 0 ? (
                                <div className="space-y-3">
                                  <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2">
                                    {filteredAvailableRaks.slice(0, 120).map(item => (
                                      <button
                                        key={item}
                                        type="button"
                                        onClick={() => handleSelectRak(item)}
                                        className={`min-h-[44px] p-2.5 text-center rounded-lg border font-mono font-bold text-sm transition-colors ${mappingForm.rak === item
                                          ? 'bg-blue-600 text-white border-blue-600'
                                          : 'bg-slate-50 hover:bg-blue-50 text-slate-800 border-slate-200 hover:border-blue-300'
                                          }`}
                                      >
                                        {item}
                                      </button>
                                    ))}
                                  </div>
                                  {filteredAvailableRaks.length > 120 && (
                                    <div className="p-3 bg-slate-50 border border-dashed border-slate-300 rounded-lg text-center text-xs text-slate-500 font-medium">
                                      Menampilkan 120 dari total {filteredAvailableRaks.length.toLocaleString('id-ID')} nomor rak. Ketik nomor di kolom pencarian untuk memilih nomor hingga 6000.
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <div className="p-8 text-center text-slate-500">
                                  <p className="text-xs font-medium">Belum ada daftar Master Rak yang cocok.</p>
                                  {rakSearch && (
                                    <button
                                      type="button"
                                      onClick={() => handleSelectRak(rakSearch.trim())}
                                      className="mt-3 min-h-[44px] bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs px-4 py-2 rounded-lg"
                                    >
                                      Gunakan "{rakSearch.trim()}"
                                    </button>
                                  )}
                                </div>
                              )
                            )}

                            {selectionMode === 'kemasan' && (
                              <div className="space-y-4">
                                <div>
                                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
                                    Pilihan Cepat (Preset Populer)
                                  </h4>
                                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                                    {filteredKemasanPresets.map(preset => {
                                      const isSelected = mappingForm.kemasan?.toUpperCase() === preset.value.toUpperCase();
                                      return (
                                        <button
                                          key={preset.value}
                                          type="button"
                                          onClick={() => handleSelectKemasan(preset.value)}
                                          className={`min-h-[48px] p-2.5 text-left rounded-xl border font-mono font-semibold text-xs flex items-center justify-between gap-2 transition-colors ${isSelected
                                            ? 'bg-amber-600 text-white border-amber-600'
                                            : preset.note
                                              ? 'bg-amber-50 hover:bg-amber-100 text-amber-950 border-amber-300 hover:border-amber-400'
                                              : 'bg-slate-50 hover:bg-amber-50 text-slate-800 border-slate-200 hover:border-amber-300'
                                            }`}
                                        >
                                          <div className="min-w-0">
                                            <span className="block font-bold leading-tight">{preset.value}</span>
                                            {preset.note && (
                                              <span className={`block text-[10px] font-sans font-medium leading-snug mt-0.5 ${isSelected ? 'text-amber-100' : 'text-amber-800'}`}>
                                                {preset.note}
                                              </span>
                                            )}
                                          </div>
                                          {isSelected && <CheckCircle2 className="w-4 h-4 text-white shrink-0" aria-hidden="true" />}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              </div>
                            )}

                            {selectionMode === 'sku' && (
                              <div className="space-y-2">
                                {/* SKU Sort & Count Toolbar */}
                                <div className="flex items-center justify-between px-3 py-2 bg-slate-100 rounded-xl text-xs">
                                  <span className="font-bold text-slate-600 text-[11px] truncate">
                                    {filteredSkus.length} SKU Ditemukan
                                  </span>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Urutan:</span>
                                    <button
                                      type="button"
                                      onClick={() => setSkuSortOrder('asc')}
                                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1 ${skuSortOrder === 'asc'
                                        ? 'bg-blue-600 text-white shadow-xs'
                                        : 'bg-white text-slate-700 hover:text-slate-900 border border-slate-200 shadow-2xs'
                                        }`}
                                    >
                                      <span>A → Z</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setSkuSortOrder('desc')}
                                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1 ${skuSortOrder === 'desc'
                                        ? 'bg-blue-600 text-white shadow-xs'
                                        : 'bg-white text-slate-700 hover:text-slate-900 border border-slate-200 shadow-2xs'
                                        }`}
                                    >
                                      <span>Z → A</span>
                                    </button>
                                  </div>
                                </div>

                                {filteredSkus.length > 0 ? (
                                  <div className="divide-y divide-slate-100">
                                    {filteredSkus.map(s => {
                                      const skuName = s.description?.trim() || s.skuCode;
                                      const isSelected = mappingForm.sku === skuName;
                                      return (
                                        <button
                                          key={s.skuCode}
                                          type="button"
                                          onClick={() => handleSelectSku(skuName)}
                                          className={`w-full min-h-[50px] sm:min-h-[54px] p-3 sm:p-3.5 text-left transition-colors flex items-center justify-between rounded-xl active:bg-slate-100 ${isSelected ? 'bg-emerald-50 text-emerald-950 font-bold border border-emerald-200' : 'hover:bg-slate-50 text-slate-800 font-medium'
                                            }`}
                                        >
                                          <div className="min-w-0 pr-3">
                                            <div className="text-xs sm:text-sm break-words leading-snug">
                                              {skuName}
                                            </div>
                                          </div>
                                          {isSelected && (
                                            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                                          )}
                                        </button>
                                      );
                                    })}
                                  </div>
                                ) : (
                                  <div className="p-8 text-center text-slate-500">
                                    <Package className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                                    <p className="text-xs font-medium">SKU tidak ditemukan di Master SKU.</p>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </AnimatePresence>
                  </div>

                  <div className="pt-1 pb-6 grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setActiveTab('dashboard')}
                      className="min-h-[52px] py-3 px-3 text-slate-700 font-semibold hover:bg-slate-50 active:scale-[0.98] bg-white border border-slate-300 rounded-xl transition-all text-xs sm:text-sm uppercase tracking-wider"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={isAutoMapping
                        ? (autoSlot.isFull || autoSlot.nextIsUsed || !mappingForm.kemasan || !mappingForm.sku)
                        : (!mappingForm.id || !mappingForm.rak || !mappingForm.kemasan || !mappingForm.sku)}
                      className="min-h-[52px] bg-blue-600 hover:bg-blue-700 active:scale-[0.98] active:bg-blue-800 text-white font-bold py-3 px-3 rounded-xl shadow-sm transition-all flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed disabled:active:scale-100 text-xs sm:text-sm uppercase tracking-wider"
                    >
                      {isAutoMapping ? <RefreshCw className="w-4 h-4" aria-hidden="true" /> : <Save className="w-4 h-4" aria-hidden="true" />}
                      <span className="truncate">{isAutoMapping ? 'Simpan & Lanjut' : 'Simpan Pemetaan'}</span>
                    </button>
                  </div>
                </form>
              </motion.div>
            )}

            {activeTab === 'settings' && (
              <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="space-y-4 pb-20">
                <div className="flex items-center justify-between px-0.5">
                  <h2 className="text-slate-900 font-bold text-base sm:text-lg tracking-tight">Pengaturan & Sistem</h2>
                </div>

                {/* Operator Profile Card */}
                <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-sm space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 bg-slate-100 border border-slate-200 rounded-lg flex items-center justify-center text-slate-700">
                        <UserIcon className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="font-bold text-sm text-slate-900">{user.displayName || 'Operator'}</h3>
                        <p className="text-xs text-slate-500 font-mono">{user.email}</p>
                      </div>
                    </div>
                    <span className="font-mono text-[10px] font-bold px-2.5 py-1 rounded-md bg-blue-50 text-blue-800 border border-blue-200 tracking-wider uppercase">
                      {isAdmin ? 'ADMIN' : 'OPERATOR'}
                    </span>
                  </div>
                </div>

                {/* Tahap Tujuan Pemetaan (read-only untuk operator) */}
                <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-sm space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">Tahap Tujuan Pemetaan</span>
                    <span
                      className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md border text-[11px] font-bold ${realtimeStatus === 'live'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : realtimeStatus === 'connecting'
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : 'bg-red-50 text-red-800 border-red-200'
                        }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${realtimeStatus === 'live' ? 'bg-emerald-600' : realtimeStatus === 'connecting' ? 'bg-amber-500' : 'bg-red-600'
                          }`}
                        aria-hidden="true"
                      />
                      {realtimeStatus === 'live' ? 'Real-time' : realtimeStatus === 'connecting' ? 'Menyambung' : 'Terputus'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-3 p-3 rounded-lg bg-blue-50 border border-blue-200">
                    <div className="min-w-0">
                      <span className="font-mono text-sm font-bold text-blue-900 block">{getStageLabel(activeMappingStage)}</span>
                      <span className="text-[11px] text-blue-800 block">Semua scan masuk disimpan ke tahap ini</span>
                    </div>
                    <span className="font-mono text-[10px] font-bold px-2 py-1 rounded bg-white text-blue-800 border border-blue-200 uppercase tracking-wider shrink-0">
                      Dikunci Admin
                    </span>
                  </div>

                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    Perubahan tahap hanya dapat dilakukan admin. Halaman ini otomatis mengikuti perubahan tanpa perlu muat
                    ulang.
                  </p>
                </div>

                {/* Database & Local Cache Status */}
                <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-sm space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">Status Database & Cache</span>
                    <div className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-600" aria-hidden="true" />
                      <span className="text-xs font-semibold text-emerald-800">Online</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <span className="text-xs text-slate-600 block font-medium">Master SKU</span>
                      <span className="font-mono text-base font-bold text-slate-900">{skuMaster.length.toLocaleString('id-ID')}</span>
                      <span className="text-[11px] text-slate-600 block">Tersimpan lokal</span>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <span className="text-xs text-slate-600 block font-medium">Master Rak</span>
                      <span className="font-mono text-base font-bold text-slate-900">{racksMaster.length.toLocaleString('id-ID')}</span>
                      <span className="text-[11px] text-slate-600 block">Tersimpan lokal</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => fetchData({ racks: true, skus: true, inventory: true })}
                    disabled={isSyncing}
                    className="min-h-[44px] w-full px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} aria-hidden="true" />
                    <span>{isSyncing ? 'Menyinkronkan Data...' : 'Muat Ulang Cache & Sinkronisasi'}</span>
                  </button>
                </div>

                {/* Menu Actions */}
                <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100 shadow-sm overflow-hidden">
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => navigate('/admin')}
                      className="w-full min-h-[56px] flex items-center justify-between p-4 hover:bg-slate-50 transition-colors text-left"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 bg-slate-100 rounded-lg flex items-center justify-center text-slate-700">
                          <ShieldCheck className="w-5 h-5" />
                        </div>
                        <div>
                          <span className="block text-sm font-bold text-slate-900">Panel Admin</span>
                          <span className="block text-xs text-slate-500">Kelola SKU, Rak Master, dan Log</span>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full min-h-[56px] flex items-center justify-between p-4 hover:bg-red-50/50 transition-colors text-left group"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 bg-red-50 rounded-lg flex items-center justify-center text-red-600">
                        <LogOut className="w-5 h-5" />
                      </div>
                      <div>
                        <span className="block text-sm font-bold text-red-600">Keluar Sistem</span>
                        <span className="block text-xs text-slate-500">Akhiri sesi operator saat ini</span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-red-400" />
                  </button>
                </div>

                {/* System Note */}
                <div className="p-3 text-center text-slate-400 font-mono text-[11px]">
                  QR SKU Finder v2.5 • Warehouse Vault WMS
                </div>
              </motion.div>
            )}

            {/* VERIFY MODAL */}
            <AnimatePresence>
              {verifyData && (
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label="Konfirmasi Lokasi"
                  className="fixed inset-0 z-[100] flex items-center justify-center p-4"
                >
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="absolute inset-0 bg-slate-900/60"
                    onClick={() => setVerifyData(null)}
                  />
                  <motion.div
                    initial={{ opacity: 0, scale: 0.96, y: 16 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.96, y: 16 }}
                    className="relative w-full max-w-sm bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden max-h-[90vh] overflow-y-auto"
                  >
                    <div className="bg-slate-900 p-6 text-center relative overflow-hidden">
                      <div className="relative z-10">
                        <div className="w-12 h-12 bg-blue-600 rounded-xl flex items-center justify-center mx-auto mb-3">
                          <CheckCircle2 className="w-6 h-6 text-white" aria-hidden="true" />
                        </div>
                        <h3 className="text-xl font-bold text-white tracking-tight mb-1">Konfirmasi Lokasi</h3>
                        <p className="text-slate-300 text-xs font-medium">Pastikan fisik barang sesuai dengan rak.</p>
                      </div>
                    </div>

                    <div className="p-5 space-y-4">
                      {verifyData.isManual ? (
                        <>
                          <div className="bg-amber-50 rounded-xl p-3.5 border border-amber-200 flex flex-col items-center relative">
                            <span className="text-[11px] font-bold text-amber-900 uppercase tracking-wider mb-2">Pilih SKU (Manual, {skuVerificationMaster.length} data)</span>
                            <button
                              type="button"
                              onClick={() => { setIsSkuPickerOpen(true); setSkuPickerSearch(manualVerifyForm.sku || ''); }}
                              className="w-full text-center text-base font-bold text-slate-900 bg-white border border-slate-300 rounded-xl p-3 outline-none hover:border-blue-500 transition-colors cursor-pointer min-h-[48px]"
                            >
                              {manualVerifyForm.sku || <span className="text-slate-600 font-semibold text-sm">Ketuk untuk pilih SKU...</span>}
                            </button>
                          </div>

                          {/* Rack Status Selector */}
                          <div className="bg-slate-50 rounded-xl p-3 border border-slate-200">
                            <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-2 block text-center">Status Lokasi Rak</span>
                            <div className="grid grid-cols-3 gap-2">
                              <button
                                type="button"
                                onClick={() => setManualVerifyForm(prev => ({ ...prev, rackStatus: 'ASSIGNED' }))}
                                className={`min-h-[60px] py-2.5 px-2 rounded-xl text-[11px] font-bold transition-colors text-center leading-tight ${manualVerifyForm.rackStatus === 'ASSIGNED'
                                  ? 'bg-blue-600 text-white'
                                  : 'bg-white text-slate-700 border border-slate-200 hover:border-blue-400'
                                  }`}
                              >
                                <div className="flex flex-col items-center gap-1 justify-center">
                                  <MapPin className={`w-5 h-5 ${manualVerifyForm.rackStatus === 'ASSIGNED' ? 'text-white' : 'text-blue-600'}`} aria-hidden="true" />
                                  <span>Ada Rak</span>
                                </div>
                              </button>
                              <button
                                type="button"
                                onClick={() => setManualVerifyForm(prev => ({ ...prev, rackStatus: 'BARANG_BARU' }))}
                                className={`min-h-[60px] py-2.5 px-2 rounded-xl text-[11px] font-bold transition-colors text-center leading-tight ${manualVerifyForm.rackStatus === 'BARANG_BARU'
                                  ? 'bg-amber-600 text-white'
                                  : 'bg-white text-slate-700 border border-slate-200 hover:border-amber-400'
                                  }`}
                              >
                                <div className="flex flex-col items-center gap-1 justify-center">
                                  <Package className={`w-5 h-5 ${manualVerifyForm.rackStatus === 'BARANG_BARU' ? 'text-white' : 'text-amber-700'}`} aria-hidden="true" />
                                  <span>Barang Baru</span>
                                </div>
                              </button>
                              <button
                                type="button"
                                onClick={() => setManualVerifyForm(prev => ({ ...prev, rackStatus: 'BELUM_ADA_RAK' }))}
                                className={`min-h-[60px] py-2.5 px-2 rounded-xl text-[11px] font-bold transition-colors text-center leading-tight ${manualVerifyForm.rackStatus === 'BELUM_ADA_RAK'
                                  ? 'bg-slate-800 text-white'
                                  : 'bg-white text-slate-700 border border-slate-200 hover:border-slate-400'
                                  }`}
                              >
                                <div className="flex flex-col items-center gap-1 justify-center">
                                  <Construction className={`w-5 h-5 ${manualVerifyForm.rackStatus === 'BELUM_ADA_RAK' ? 'text-white' : 'text-slate-700'}`} aria-hidden="true" />
                                  <span>Belum Ada Rak</span>
                                </div>
                              </button>
                            </div>
                          </div>

                          {/* Conditional Rack Location Form (2 Kolom: ID & Rak) */}
                          {manualVerifyForm.rackStatus === 'ASSIGNED' ? (
                            <div className="bg-blue-50/70 rounded-xl p-4 border border-blue-200 flex flex-col items-center">
                              <span className="text-[11px] font-bold text-blue-800 uppercase tracking-wider mb-2">Lokasi Rak Manual (ID - Rak)</span>
                              <div className="flex items-center justify-center gap-2 text-xl font-bold text-slate-900">
                                <input
                                  type="text"
                                  aria-label="Kolom ID Rak"
                                  value={manualVerifyForm.part1}
                                  onChange={(e) => {
                                    const val = e.target.value.toUpperCase();
                                    setManualVerifyForm(prev => ({ ...prev, part1: val }));
                                  }}
                                  className="w-24 min-h-[44px] text-center bg-white border-2 border-slate-300 rounded-xl p-2 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-200 uppercase font-mono font-bold text-lg"
                                  placeholder="A1"
                                />
                                <span className="text-slate-500 font-bold">-</span>
                                <input
                                  type="text"
                                  aria-label="Nomor Rak"
                                  value={manualVerifyForm.part2}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setManualVerifyForm(prev => ({ ...prev, part2: val }));
                                  }}
                                  className="w-24 min-h-[44px] text-center bg-white border-2 border-slate-300 rounded-xl p-2 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-200 font-mono font-bold text-lg"
                                  placeholder="01"
                                />
                              </div>
                            </div>
                          ) : manualVerifyForm.rackStatus === 'BARANG_BARU' ? (
                            <div className="bg-amber-50 rounded-xl p-4 border border-amber-200 flex flex-col items-center text-center">
                              <Package className="w-10 h-10 text-amber-700 mb-2" strokeWidth={1.75} aria-hidden="true" />
                              <span className="text-sm font-bold text-amber-900">Barang Baru</span>
                              <p className="text-xs text-amber-800 mt-1 leading-relaxed">Barang ini belum memiliki lokasi rak. Akan dicatat tanpa lokasi.</p>
                            </div>
                          ) : (
                            <div className="bg-slate-100 rounded-xl p-4 border border-slate-200 flex flex-col items-center text-center">
                              <Construction className="w-10 h-10 text-slate-700 mb-2" strokeWidth={1.75} aria-hidden="true" />
                              <span className="text-sm font-bold text-slate-900">Belum Ada Rak</span>
                              <p className="text-xs text-slate-700 mt-1 leading-relaxed">Menunggu rak gudang tersedia. Akan dicatat untuk penempatan nanti.</p>
                            </div>
                          )}
                        </>
                      ) : (
                        <>
                          <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200 flex flex-col items-center">
                            <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">SKU Barang</span>
                            <span className="text-base font-bold text-slate-900 text-center break-words">{verifyData.sku}</span>
                          </div>

                          <div className="bg-blue-50 rounded-xl p-3.5 border border-blue-200 flex flex-col items-center">
                            <span className="text-[11px] font-bold text-blue-800 uppercase tracking-wider mb-1">Lokasi Rak</span>
                            <span className="text-xl font-mono font-black text-blue-800">{verifyData.shelfId}</span>
                          </div>
                        </>
                      )}

                      <div className="flex gap-2.5 pt-2">
                        <button
                          type="button"
                          onClick={() => setVerifyData(null)}
                          className="flex-1 min-h-[44px] py-3 rounded-xl border border-slate-300 text-slate-700 font-bold hover:bg-slate-100 transition-colors text-xs"
                        >
                          Batal
                        </button>
                        <button
                          type="button"
                          onClick={handleConfirmVerify}
                          className="flex-1 min-h-[44px] py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold transition-colors active:scale-[0.98] text-xs"
                        >
                          Ya, Sesuai
                        </button>
                      </div>
                    </div>
                  </motion.div>
                </div>
              )}
            </AnimatePresence>

            {/* FULLSCREEN SKU PICKER OVERLAY (Mobile-friendly) */}
            <AnimatePresence>
              {isSkuPickerOpen && (
                <motion.div
                  role="dialog"
                  aria-modal="true"
                  aria-label="Pilih SKU Verifikasi"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="fixed inset-0 z-[200] bg-white flex flex-col"
                >
                  {/* Header with search */}
                  <div className="bg-slate-900 px-4 pt-5 pb-4 border-b border-slate-800">
                    <div className="flex items-center gap-3 mb-3.5">
                      <button
                        type="button"
                        aria-label="Tutup daftar SKU"
                        onClick={() => { setIsSkuPickerOpen(false); setSkuPickerSearch(''); }}
                        className="min-w-[44px] min-h-[44px] bg-slate-800 hover:bg-slate-700 rounded-xl flex items-center justify-center border border-slate-700 text-white transition-colors"
                      >
                        <X className="w-5 h-5" aria-hidden="true" />
                      </button>
                      <div>
                        <h3 className="text-base sm:text-lg font-bold text-white tracking-tight">Pilih SKU</h3>
                        <p className="text-slate-300 text-xs font-medium">{skuVerificationMaster.length} SKU tersedia</p>
                      </div>
                    </div>
                    <div className="relative">
                      <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" aria-hidden="true" />
                      <input
                        type="text"
                        aria-label="Cari SKU"
                        autoFocus
                        value={skuPickerSearch}
                        onChange={(e) => setSkuPickerSearch(e.target.value.toUpperCase())}
                        placeholder="Cari SKU..."
                        className="w-full min-h-[44px] pl-10 pr-12 py-2.5 bg-white border border-slate-300 rounded-xl text-slate-900 placeholder:text-slate-500 font-semibold text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30"
                      />
                      {skuPickerSearch && (
                        <button
                          type="button"
                          aria-label="Bersihkan pencarian SKU"
                          onClick={() => setSkuPickerSearch('')}
                          className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] text-slate-500 hover:text-slate-800 rounded-lg flex items-center justify-center"
                        >
                          <X className="w-4 h-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* SKU List */}
                  <div className="flex-1 overflow-y-auto">
                    {(() => {
                      const q = skuPickerSearch.toLowerCase().trim();
                      const filtered = q
                        ? skuVerificationMaster.filter(s => s.toLowerCase().includes(q))
                        : skuVerificationMaster;

                      if (filtered.length === 0) {
                        return (
                          <div className="flex flex-col items-center justify-center py-20 px-6 text-center">
                            <Search className="w-12 h-12 text-slate-200 mb-4" />
                            <p className="text-slate-400 font-bold text-sm">
                              {skuVerificationMaster.length === 0
                                ? 'Tabel sku_verification_master kosong. Pastikan data sudah di-import dan RLS policy sudah benar.'
                                : `Tidak ada SKU yang cocok dengan "${skuPickerSearch}"`
                              }
                            </p>
                          </div>
                        );
                      }

                      return filtered.slice(0, 200).map((sku, idx) => (
                        <button
                          key={sku}
                          onClick={() => {
                            setManualVerifyForm(prev => ({ ...prev, sku }));
                            setIsSkuPickerOpen(false);
                            setSkuPickerSearch('');
                          }}
                          className={`w-full text-left px-5 py-4 flex items-center justify-between border-b border-slate-100 active:bg-orange-50 transition-colors ${manualVerifyForm.sku === sku ? 'bg-orange-50' : 'bg-white'
                            }`}
                        >
                          <span className="font-bold text-slate-800 text-[14px]">{sku}</span>
                          {manualVerifyForm.sku === sku && (
                            <CheckCircle2 className="w-5 h-5 text-orange-500 flex-shrink-0" />
                          )}
                        </button>
                      ));
                    })()}
                    {skuVerificationMaster.length > 200 && !skuPickerSearch && (
                      <div className="px-5 py-3 text-center text-xs text-slate-400 font-semibold bg-slate-50">
                        Menampilkan 200 dari {skuVerificationMaster.length}. Gunakan pencarian untuk mempersempit.
                      </div>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </MainLayout>
        } />

        {user && isAdmin && (
          <Route path="/admin" element={<AdminPanel user={user} inventory={inventory} inventory2={inventory2} inventory3={inventory3} inventory4={inventory4} inventory5={inventory5} allInventoryMaster={allInventoryMaster} stageSettings={stageSettings} activeMappingStage={activeMappingStage} realtimeStatus={realtimeStatus} skuMaster={skuMaster} racksMaster={racksMaster} addToast={addToast} onRefresh={fetchData} />} />
        )}
      </Routes>


      {/* Modal Revisi Pemetaan Duplikat (Dasbor) */}
      <AnimatePresence>
        {editingDupDashboardItem && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Revisi Pemetaan Duplikat"
            className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-slate-900/55"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="bg-white rounded-2xl max-w-lg w-full p-5 sm:p-6 shadow-xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                    <Edit3 className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div>
                    <h4 className="font-bold text-sm text-slate-900">Revisi Pemetaan Duplikat</h4>
                    <span className="text-xs text-slate-600 font-medium">Target: {editingDupDashboardItem._stageLabel}</span>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Tutup modal revisi duplikat"
                  onClick={() => setEditingDupDashboardItem(null)}
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>

              <form onSubmit={handleSaveDupDashboardEdit} className="space-y-3">
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block mb-1">1. Kolom ID</label>
                    <input
                      type="text"
                      required
                      value={editDupDashboardForm.idPart}
                      onChange={(e) => setEditDupDashboardForm(p => ({ ...p, idPart: e.target.value.toUpperCase() }))}
                      placeholder="A1, B2..."
                      className="w-full min-h-[44px] px-3 border border-slate-300 rounded-xl font-mono font-bold text-sm uppercase"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block mb-1">2. Rak</label>
                    <input
                      type="text"
                      required
                      value={editDupDashboardForm.rakPart}
                      onChange={(e) => setEditDupDashboardForm(p => ({ ...p, rakPart: e.target.value }))}
                      placeholder="01, 02..."
                      className="w-full min-h-[44px] px-3 border border-slate-300 rounded-xl font-mono font-bold text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block mb-1">3. Kemasan</label>
                    <input
                      type="text"
                      value={editDupDashboardForm.kemasanPart}
                      onChange={(e) => setEditDupDashboardForm(p => ({ ...p, kemasanPart: e.target.value.toUpperCase() }))}
                      placeholder="BOX, PCS..."
                      className="w-full min-h-[44px] px-3 border border-slate-300 rounded-xl font-mono font-bold text-sm uppercase"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block mb-1">4. SKU Terisi</label>
                  <input
                    type="text"
                    required
                    value={editDupDashboardForm.sku}
                    onChange={(e) => setEditDupDashboardForm(p => ({ ...p, sku: e.target.value }))}
                    className="w-full min-h-[44px] px-3 border border-slate-300 rounded-xl font-bold text-sm"
                  />
                </div>

                <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-3 text-xs space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-1 text-blue-900 font-medium">
                    <span>Penginput Semula:</span>
                    <span className="font-mono font-bold break-all">{editingDupDashboardItem.userEmail}</span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-1 text-blue-900 font-medium">
                    <span>Penginput Pembaruan:</span>
                    <span className="font-mono font-bold text-blue-800 break-all">{user.email} (Anda)</span>
                  </div>
                  <p className="text-[11px] text-blue-800 pt-1 border-t border-blue-200">
                    *Kolom penginput otomatis diperbarui ke email Anda dan jejak penginput sebelumnya dicatat di riwayat revisi.
                  </p>
                </div>

                <div className="pt-2 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingDupDashboardItem(null)}
                    className="min-h-[44px] px-4 py-2 border border-slate-300 text-slate-700 rounded-xl font-bold text-xs hover:bg-slate-50"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingDupDashboardEdit}
                    className="min-h-[44px] px-5 py-2 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-xl font-bold text-xs disabled:opacity-50"
                  >
                    {isSavingDupDashboardEdit ? 'Menyimpan...' : 'Simpan Revisi'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}

        {/* Modal Input List SKU untuk Dicetak */}
        {showAddPrintModal && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Input List SKU untuk Dicetak"
            className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-slate-900/60"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              className="bg-white rounded-2xl max-w-lg w-full p-5 sm:p-6 shadow-xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                    <Printer className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div>
                    <h4 className="font-bold text-sm text-slate-900">Input List SKU untuk Dicetak</h4>
                    <span className="text-xs text-slate-600 font-medium">Staf dapat menempel banyak SKU sekaligus</span>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Tutup modal input SKU cetak"
                  onClick={() => setShowAddPrintModal(false)}
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>

              {/* Mode Toggle: Bulk Paste vs Satuan */}
              <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => setAddPrintMode('bulk')}
                  className={`flex-1 min-h-[40px] py-1.5 px-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${addPrintMode === 'bulk' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                >
                  Tempel Banyak SKU (Bulk)
                </button>
                <button
                  type="button"
                  onClick={() => setAddPrintMode('single')}
                  className={`flex-1 min-h-[40px] py-1.5 px-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${addPrintMode === 'single' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                >
                  Input Satuan
                </button>
              </div>

              <form onSubmit={handleAddBulkPrint} className="space-y-3">
                {addPrintMode === 'bulk' ? (
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
                      Daftar SKU (Satu per baris):
                    </label>
                    <textarea
                      rows={6}
                      required
                      value={bulkPrintInput}
                      onChange={(e) => setBulkPrintInput(e.target.value)}
                      placeholder={`Tempel daftar SKU di sini, contoh:\nBAG-DCB-45/B5\nBINDERNOTE-B5-MHAC-M131/GREEN\nB4-39-PCS\tBAG-B-002`}
                      className="w-full p-3 border border-slate-300 rounded-xl font-mono text-xs focus:border-blue-600 focus:ring-1 focus:ring-blue-600 outline-none"
                    />
                    <p className="text-xs text-slate-600 leading-relaxed">
                      <strong>Pencarian Rak Otomatis:</strong> Sistem akan mencocokkan setiap SKU dengan koordinat rak yang ada di inventaris gudang.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div>
                      <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">
                        Kode / Nama SKU
                      </label>
                      <input
                        type="text"
                        required
                        value={singlePrintSku}
                        onChange={(e) => {
                          const val = e.target.value;
                          setSinglePrintSku(val);
                          const foundShelf = findShelfForSku(val);
                          if (foundShelf !== '-') {
                            setSinglePrintShelf(foundShelf);
                          }
                        }}
                        placeholder="Contoh: BAG-DCB-45/B5"
                        className="w-full min-h-[44px] px-3 border border-slate-300 rounded-xl text-sm font-bold"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">
                        Koordinat Rak (Otomatis / Manual)
                      </label>
                      <input
                        type="text"
                        value={singlePrintShelf}
                        onChange={(e) => setSinglePrintShelf(e.target.value.toUpperCase())}
                        placeholder="Contoh: B2-30-PCS"
                        className="w-full min-h-[44px] px-3 border border-slate-300 rounded-xl font-mono text-sm font-bold"
                      />
                    </div>
                  </div>
                )}

                <div className="pt-2 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowAddPrintModal(false)}
                    className="min-h-[44px] px-4 py-2 border border-slate-300 text-slate-700 rounded-xl font-bold text-xs hover:bg-slate-50 cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingPrint}
                    className="min-h-[44px] px-5 py-2 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    <span>{isSubmittingPrint ? 'Memproses...' : 'Tambahkan ke Antrean'}</span>
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}

        {/* Modal Konfirmasi Reset Antrean Cetak */}
        {showResetConfirmModal && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Konfirmasi reset antrean cetak"
            className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-slate-900/60"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              className="bg-white rounded-2xl max-w-md w-full p-5 sm:p-6 shadow-xl border border-slate-200 space-y-4"
            >
              <div className="flex items-start gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-700 shrink-0">
                  <RotateCcw className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h4 className="font-bold text-base text-slate-900">Reset & Arsipkan Antrean Cetak?</h4>
                  <p className="text-xs text-slate-600 font-medium mt-1 leading-relaxed">
                    Sebanyak <strong>{printQueue.length} SKU</strong> saat ini akan otomatis disimpan ke menu <strong>Riwayat Cetak</strong> dengan waktu & tanggal lengkap.
                  </p>
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs text-slate-700 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">Total SKU yang Diarsipkan:</span>
                  <span className="font-mono font-bold text-slate-900">{printQueue.length} item</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">Waktu Reset:</span>
                  <span className="font-mono text-slate-800">{new Date().toLocaleString('id-ID')}</span>
                </div>
                <p className="text-xs text-slate-600 pt-1.5 border-t border-slate-200">
                  Setelah di-reset, antrean cetak akan bersih dan staf dapat menginput list SKU baru. Data ini tetap dapat dicetak ulang dari tab Riwayat.
                </p>
              </div>

              <div className="pt-2 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowResetConfirmModal(false)}
                  className="min-h-[44px] px-4 py-2 border border-slate-300 text-slate-700 rounded-xl font-bold text-xs hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={isResettingPrint}
                  onClick={handleResetPrintQueue}
                  className="min-h-[44px] px-5 py-2 bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" aria-hidden="true" />
                  <span>{isResettingPrint ? 'Mereset...' : 'Ya, Reset & Simpan ke Riwayat'}</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}

        {/* Modal Detail Riwayat Sesi Cetak */}
        {previewHistorySession && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Detail riwayat sesi cetak"
            className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-slate-900/60"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              className="bg-white rounded-2xl max-w-2xl w-full p-4 sm:p-6 shadow-xl border border-slate-200 space-y-4 max-h-[88vh] flex flex-col"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3 shrink-0 gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                    <History className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <h4 className="font-bold text-sm text-slate-900 truncate">{previewHistorySession.title}</h4>
                    <span className="text-xs text-slate-600 font-medium block truncate">
                      Waktu: {new Date(previewHistorySession.created_at).toLocaleString('id-ID')} • {previewHistorySession.total_items} SKU
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Tutup detail riwayat cetak"
                  onClick={() => setPreviewHistorySession(null)}
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl shrink-0 cursor-pointer"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>

              {/* Table list of items in this session */}
              <div className="overflow-auto flex-1 border border-slate-200 rounded-xl max-h-[50vh]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 sticky top-0 border-b border-slate-200">
                    <tr className="font-bold text-slate-700 uppercase">
                      <th className="px-3 py-2.5 w-10 text-center">No</th>
                      <th className="px-3 py-2.5 w-28 sm:w-1/3">Rak</th>
                      <th className="px-3 py-2.5">SKU</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {previewHistorySession.items.map((it, idx) => (
                      <tr key={idx} className="hover:bg-slate-50">
                        <td className="px-3 py-2 text-center font-mono font-bold text-slate-500">{idx + 1}</td>
                        <td className="px-3 py-2 font-mono font-bold text-blue-700 whitespace-nowrap">{it.shelf_id || '-'}</td>
                        <td className="px-3 py-2 font-bold text-slate-900 break-words">{it.sku}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-t border-slate-100 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const textLines = previewHistorySession.items.map(it => `${it.shelf_id || '-'}\t${it.sku}`).join('\n');
                    navigator.clipboard.writeText(textLines);
                    addToast('Data sesi disalin ke clipboard!', 'success');
                  }}
                  className="min-h-[44px] px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Salin Teks</span>
                </button>

                <div className="grid grid-cols-2 sm:flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPreviewHistorySession(null)}
                    className="min-h-[44px] px-4 py-2 border border-slate-300 text-slate-700 rounded-xl font-bold text-xs hover:bg-slate-50 cursor-pointer"
                  >
                    Tutup
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRestoreHistoryToQueue(previewHistorySession)}
                    className="min-h-[44px] px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Pulihkan Antrean</span>
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Global Toast System */}
      <div className="fixed top-24 left-1/2 -translate-x-1/2 z-[9999] pointer-events-none flex flex-col items-center w-[85%] max-w-sm">
        <AnimatePresence>
          {toasts.map(toast => (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: -40, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -20, scale: 0.9 }}
              className={`px-5 py-3.5 rounded-xl shadow-2xl flex items-center gap-3 w-full border mt-2 ${toast.type === 'success' ? 'bg-emerald-900 border-emerald-500 text-white' :
                toast.type === 'error' ? 'bg-red-900 border-red-500 text-white' : 'bg-slate-800 border-slate-600 text-white'
                }`}
            >
              <div className={`w-3.5 h-3.5 rounded-full flex-shrink-0 ${toast.type === 'success' ? 'bg-emerald-400' :
                toast.type === 'error' ? 'bg-red-400' : 'bg-slate-400'
                }`} />
              <p className="text-[13px] font-bold tracking-tight">{toast.message}</p>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </>
  );
}
