import React, { useState, useMemo, useRef } from 'react';
import {
  Package,
  Layers,
  Trash2,
  Plus,
  ChevronLeft,
  ChevronRight,
  ChevronFirst,
  ChevronLast,
  X,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Save,
  Edit3,
  Search,
  Download,
  Upload,
  Clock,
  Terminal,
  Play,
  Database,
  Info,
  FileSpreadsheet,
  FileText,
  Calendar,
  History,
  Target
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { supabase } from './lib/supabase';
import * as XLSX from 'xlsx';

interface SKUMaster {
  skuCode: string;
  description: string;
}

interface RackMaster {
  rackCode: string;
  id: string;
  rak: string;
}

interface InventoryItem {
  id: string;
  shelfId: string;
  sku: string;
  qty: number;
  userEmail: string;
  timestamp: string;
  editHistory?: any[];
}

type MappingStageKey = 'inventory' | 'inventory2' | 'inventory3' | 'inventory4' | 'inventory5';
type RealtimeStatus = 'live' | 'connecting' | 'offline';

const MAPPING_STAGE_OPTIONS: MappingStageKey[] = ['inventory', 'inventory2', 'inventory3', 'inventory4', 'inventory5'];

const getStageLabel = (stageKey: string) =>
  stageKey === 'inventory' ? 'Tahap 1' : `Tahap ${stageKey.replace('inventory', '')}`;

const formatStageMoment = (value?: string | null) => {
  if (!value) return 'Belum pernah diubah';
  const date = new Date(value);
  if (isNaN(date.getTime())) return 'Belum pernah diubah';
  return date.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
};

interface AdminPanelProps {
  user: any;
  inventory: InventoryItem[];
  inventory2: InventoryItem[];
  inventory3: InventoryItem[];
  inventory4: InventoryItem[];
  inventory5: InventoryItem[];
  skuMaster: SKUMaster[];
  racksMaster: RackMaster[];
  allInventoryMaster: { id: string, shelfId: string, sku: string }[];
  stageSettings: { [key: string]: boolean };
  activeMappingStage?: MappingStageKey;
  realtimeStatus?: RealtimeStatus;
  addToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  onRefresh: () => void;
}

const itemsPerPage = 50;

const SQL_HISTORY_KEY = 'vault_sql_history';
const SQL_HISTORY_LIMIT = 25;
const SQL_RESULT_ROW_LIMIT = 200;
const SQL_DANGER_PATTERN = /^\s*(insert|update|delete|drop|alter|truncate|create|grant|revoke|comment|copy|vacuum)\b/i;

const SQL_TEMPLATES: { label: string; query: string }[] = [
  {
    label: 'Tahap aktif',
    query: "select id, settings, updated_at, updated_by from app_settings where id = 'active_mapping_stage';"
  },
  {
    label: 'Jumlah per tahap',
    query:
      "select 'Tahap 1' as tahap, count(*) as jumlah from inventory\nunion all select 'Tahap 2', count(*) from inventory2\nunion all select 'Tahap 3', count(*) from inventory3\nunion all select 'Tahap 4', count(*) from inventory4\nunion all select 'Tahap 5', count(*) from inventory5;"
  },
  {
    label: 'Log terbaru',
    query:
      'select created_at, user_email, action_type, table_name, record_id from activity_logs order by created_at desc limit 20;'
  },
  {
    label: 'Riwayat tahap',
    query:
      "select created_at, user_email, old_data, new_data from activity_logs where action_type = 'UPDATE_MAPPING_STAGE' order by created_at desc limit 10;"
  }
];

type ImportRow = {
  shelf_id: string;
  sku: string;
  sub_type: string | null;
  line: number;
  id_custom: string;
  lokasi_rak: string;
};

type ImportPreview = {
  rows: ImportRow[];
  skipped: { line: number; reason: string }[];
  fileName: string;
};

type ImportColumnMap = {
  idCustom: number;
  sku: number;
  lokasiRak: number;
  subType: number;
};

const IMPORT_CHUNK_SIZE = 500;
const IMPORT_PREVIEW_LIMIT = 8;

const IMPORT_TEXT_SAMPLE = [
  '107-PCS;MATHSET-MS-421;A12',
  '108-BOX;BUKU-TULIS-SIDU-38;A13',
  '109-PACK;SPIDOL-SNOWMAN-HITAM;B2'
].join('\n');

const IMPORT_TEMPLATE_FILE_NAME = 'Template_Import_Pemetaan.xlsx';

const normalizeShelfId = (raw: string) =>
  String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');

const splitShelfId = (shelfId: string) => {
  const parts = shelfId.split('-').filter(Boolean);
  return {
    idPart: parts[0] || '',
    rakPart: parts[1] || '',
    subType: parts.length > 2 ? parts.slice(2).join('-') : ''
  };
};

// Zona = segmen seperti A1 / B12, nomor rak = segmen angka murni.
// Dua-duanya dicari di posisi mana pun supaya format lama "107-PCS-A12" dan
// format baru "A12-107-PCS" sama-sama terbaca.
const SHELF_ZONE_PATTERN = /^[A-Z]{1,2}\d{1,4}$/;
const parseShelfSlot = (shelfId: string) => {
  const parts = normalizeShelfId(shelfId).split('-').filter(Boolean);
  const zonePart = parts.find(part => SHELF_ZONE_PATTERN.test(part)) || '';
  const rackNum = parts
    .map(part => (/^\d{1,5}$/.test(part) ? parseInt(part, 10) : NaN))
    .find(num => Number.isFinite(num));
  return { zonePart, rackNum: rackNum ?? NaN };
};

const IMPORT_HEADER_ID_CUSTOM = /(id custom|kode custom|id khusus|id internal|id barang|id produk|^id$)/;
const IMPORT_HEADER_SKU = /(sku|kode|kode barang|item|barang)/;
const IMPORT_HEADER_LOKASI = /(lokasi|location|posisi|koordinat|coordinate|shelf|rak|rack)/;
const IMPORT_HEADER_SUBTYPE = /(kemasan|packaging|sub tipe|subtype|tipe|type)/;

const resolveImportColumns = (cells: string[]): ImportColumnMap | null => {
  const map: ImportColumnMap = { idCustom: -1, sku: -1, lokasiRak: -1, subType: -1 };

  // Baris data seperti "107-PCS;MATHSET-MS-421;A12" mengandung kata header
  // sekaligus angka. Header sungguhan tidak memuat angka, jadi baris berangka
  // tidak pernah diperlakukan sebagai header dan tidak ikut terbuang.
  if (cells.some(cell => /\d/.test(String(cell ?? '')))) return null;

  cells.forEach((cell, index) => {
    const key = String(cell ?? '')
      .toLowerCase()
      .replace(/[^a-z0-9 ]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!key) return;

    if (map.idCustom === -1 && IMPORT_HEADER_ID_CUSTOM.test(key)) map.idCustom = index;
    else if (map.sku === -1 && IMPORT_HEADER_SKU.test(key)) map.sku = index;
    else if (map.lokasiRak === -1 && IMPORT_HEADER_LOKASI.test(key)) map.lokasiRak = index;
    else if (map.subType === -1 && IMPORT_HEADER_SUBTYPE.test(key)) map.subType = index;
  });

  return map.sku !== -1 && map.lokasiRak !== -1 ? map : null;
};

const isHeaderRow = (cells: string[]) => {
  const joined = cells.join(' ').toLowerCase();
  return /(rak|shelf|koordinat|lokasi|sku|kode|kemasan|sub|custom)/.test(joined) && !/\d/.test(joined);
};

const splitImportTextLine = (line: string): string[] => {
  if (line.includes('\t')) return line.split('\t');
  if (line.includes(';')) return line.split(';');
  if (line.includes('|')) return line.split('|');
  if (line.includes(',')) return line.split(',');
  return [line];
};

const isDangerousSql = (query: string) => {
  const clean = query.replace(/--[^\n]*/g, ' ').replace(/\/\*[\s\S]*?\*\//g, ' ');
  return clean
    .split(';')
    .map(part => part.trim())
    .filter(Boolean)
    .some(part => SQL_DANGER_PATTERN.test(part));
};

export default function AdminPanel({ user, inventory = [], inventory2 = [], inventory3 = [], inventory4 = [], inventory5 = [], allInventoryMaster = [], stageSettings, activeMappingStage = 'inventory', realtimeStatus = 'connecting', skuMaster, racksMaster, addToast, onRefresh }: AdminPanelProps) {
  const [activeSubTab, setActiveSubTab] = useState<'sku' | 'racks' | 'inventory' | 'master_all' | 'settings' | 'stages' | 'logs' | 'sql' | 'sku_new' | 'duplicate_sku'>('inventory');

  // File input refs
  const skuFileInputRef = useRef<HTMLInputElement>(null);
  const masterFileInputRef = useRef<HTMLInputElement>(null);

  // SKU New State
  const [skuNewList, setSkuNewList] = useState<{ id: string, sku: string }[]>([]);
  const [showBulkSkuNew, setShowBulkSkuNew] = useState(false);
  const [bulkSkuNewInput, setBulkSkuNewInput] = useState('');
  const [skuNewSearch, setSkuNewSearch] = useState('');

  // SKU State
  const [skuPage, setSkuPage] = useState(1);
  const [skuSearch, setSkuSearch] = useState('');
  const [selectedSkus, setSelectedSkus] = useState<Set<string>>(new Set());
  const [skuForm, setSkuForm] = useState<SKUMaster>({ skuCode: '', description: '' });
  const [editingSku, setEditingSku] = useState<string | null>(null);
  const [showBulkSkuExcel, setShowBulkSkuExcel] = useState(false);
  const [showBulkSkuText, setShowBulkSkuText] = useState(false);
  const [bulkSkuInput, setBulkSkuInput] = useState('');

  // Rack State (2 Kolom: ID & RAK)
  const [rackPage, setRackPage] = useState(1);
  const [rackSearch, setRackSearch] = useState('');
  const [selectedRacks, setSelectedRacks] = useState<Set<string>>(new Set());
  const [rackForm, setRackForm] = useState<RackMaster>({ rackCode: '', id: '', rak: '' });
  const [editingRack, setEditingRack] = useState<string | null>(null);
  const [showBulkRack, setShowBulkRack] = useState(false);
  const [bulkRackInput, setBulkRackInput] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [genProgress, setGenProgress] = useState(0);
  const [genStatusText, setGenStatusText] = useState('');
  const [showGenModal, setShowGenModal] = useState(false);
  const [genIdType, setGenIdType] = useState<'ALL' | 'AB' | 'A' | 'B' | 'C' | 'D' | 'E'>('ALL');
  const [genIdMax, setGenIdMax] = useState(100);
  const [genRakStart, setGenRakStart] = useState(1);
  const [genRakEnd, setGenRakEnd] = useState(6000);

  // Inventory State
  const [invPage, setInvPage] = useState(1);
  const [invSearch, setInvSearch] = useState('');
  const [invStartDate, setInvStartDate] = useState('');
  const [invEndDate, setInvEndDate] = useState('');
  const [selectedInv, setSelectedInv] = useState<Set<string>>(new Set());
  const [isDeletingInv, setIsDeletingInv] = useState(false);

  // Import Data Pemetaan
  const importFileInputRef = useRef<HTMLInputElement>(null);
  const importTextFileInputRef = useRef<HTMLInputElement>(null);
  const [importPanelMode, setImportPanelMode] = useState<'closed' | 'excel' | 'text'>('closed');
  const [importTextValue, setImportTextValue] = useState('');
  const [importTextCopied, setImportTextCopied] = useState(false);
  const [importPreview, setImportPreview] = useState<ImportPreview | null>(null);
  const [importTarget, setImportTarget] = useState<MappingStageKey>(activeMappingStage);
  const [isImporting, setIsImporting] = useState(false);
  const [importProgress, setImportProgress] = useState('');
  const [importResult, setImportResult] = useState<{
    inserted: number;
    skippedDuplicate: number;
    skippedInvalid: number;
    table: MappingStageKey;
  } | null>(null);

  // Duplicate SKU State
  const [duplicateStages, setDuplicateStages] = useState<string[]>(['inventory']);
  const [isSavingDupConfig, setIsSavingDupConfig] = useState(false);
  const [duplicateSearch, setDuplicateSearch] = useState('');
  const [duplicatePage, setDuplicatePage] = useState(1);
  const [editingDupItem, setEditingDupItem] = useState<{
    id: string;
    shelfId: string;
    sku: string;
    userEmail: string;
    _stageTable: string;
    _stageLabel: string;
    editHistory?: any[];
  } | null>(null);
  const [editDupForm, setEditDupForm] = useState({ idPart: '', rakPart: '', kemasanPart: '', sku: '' });
  const [isSavingDupEdit, setIsSavingDupEdit] = useState(false);

  // State Edit Pemetaan Inventaris
  const [editingInvItem, setEditingInvItem] = useState<{
    id: string;
    shelfId: string;
    sku: string;
    userEmail: string;
    editHistory?: any[];
  } | null>(null);
  const [editInvForm, setEditInvForm] = useState({ idPart: '', rakPart: '', kemasanPart: '', sku: '' });
  const [isSavingInvEdit, setIsSavingInvEdit] = useState(false);

  // Load duplicate_sku_config from Supabase app_settings
  React.useEffect(() => {
    const loadDupConfig = async () => {
      try {
        const { data } = await supabase.from('app_settings').select('settings').eq('id', 'duplicate_sku_config').maybeSingle();
        if (data?.settings?.stages && Array.isArray(data.settings.stages) && data.settings.stages.length > 0) {
          setDuplicateStages(data.settings.stages);
        }
      } catch (e) {
        console.error('Error load duplicate_sku_config:', e);
      }
    };
    loadDupConfig();
  }, []);

  // Log & SQL States
  const [logs, setLogs] = useState<any[]>([]);
  const [isLogsLoading, setIsLogsLoading] = useState(false);
  const [logSearch, setLogSearch] = useState('');
  const [selectedLogDetail, setSelectedLogDetail] = useState<any | null>(null);
  const [sqlQuery, setSqlQuery] = useState('');
  const [sqlResult, setSqlResult] = useState<any>(null);
  const [isSqlLoading, setIsSqlLoading] = useState(false);
  const [sqlHistory, setSqlHistory] = useState<{ query: string; at: string }[]>([]);
  const [sqlLastRun, setSqlLastRun] = useState<{ durationMs: number; rowCount: number | null } | null>(null);
  const [pendingSql, setPendingSql] = useState<string | null>(null);
  const [showSqlHistory, setShowSqlHistory] = useState(false);
  const [sqlView, setSqlView] = useState<'table' | 'json'>('table');
  const sqlEditorRef = useRef<HTMLTextAreaElement>(null);

  React.useEffect(() => {
    try {
      const raw = localStorage.getItem(SQL_HISTORY_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        setSqlHistory(
          parsed
            .filter((item: any) => typeof item?.query === 'string' && item.query.trim())
            .slice(0, SQL_HISTORY_LIMIT)
        );
      }
    } catch (e) {
      console.error('Gagal membaca riwayat SQL:', e);
    }
  }, []);

  React.useEffect(() => {
    if (!pendingSql) return;
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSqlLoading) setPendingSql(null);
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [pendingSql, isSqlLoading]);

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (selectedLogDetail) setSelectedLogDetail(null);
      else if (editingInvItem) setEditingInvItem(null);
      else if (editingDupItem) setEditingDupItem(null);
      else if (showGenModal) setShowGenModal(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedLogDetail, editingInvItem, editingDupItem, showGenModal]);

  // Master All State (sku_all_master_new)
  const [masterAllPage, setMasterAllPage] = useState(1);
  const [masterAllSearch, setMasterAllSearch] = useState('');
  const [selectedMasterAll, setSelectedMasterAll] = useState<Set<string>>(new Set());
  const [masterForm, setMasterForm] = useState({ shelfId: '', sku: '' });
  const [editingMasterItem, setEditingMasterItem] = useState<{ id?: string, shelfId: string, sku: string, oldShelfId?: string, oldSku?: string } | null>(null);
  const [showBulkMasterExcel, setShowBulkMasterExcel] = useState(false);
  const [showBulkMasterText, setShowBulkMasterText] = useState(false);
  const [bulkMasterInput, setBulkMasterInput] = useState('');

  React.useEffect(() => {
    if (activeSubTab === 'sku_new') {
      fetchSkuNew();
    }
  }, [activeSubTab]);

  const fetchSkuNew = async () => {
    try {
      const { data, error } = await supabase.from('sku_new').select('*').order('created_at', { ascending: false }).limit(200);
      if (error) throw error;
      setSkuNewList(data || []);
    } catch (e: any) {
      addToast('Gagal memuat SKU New: ' + e.message, 'error');
    }
  };

  const handleBulkSkuNewUpload = async () => {
    if (!bulkSkuNewInput.trim()) return;
    setIsGenerating(true);
    try {
      const lines = bulkSkuNewInput.split('\n').map(l => l.trim()).filter(l => l);
      const data = lines.map(line => {
        const parts = line.split(/[\t,]+|\s{2,}/);
        if (parts.length >= 2) return { id: parts[0].trim(), sku: parts[1].trim() };
        return null;
      }).filter(Boolean) as { id: string, sku: string }[];

      if (data.length === 0) throw new Error("Format tidak valid. Gunakan format: ID [Tab/Koma/Spasi] SKU");

      for (let i = 0; i < data.length; i += 1000) {
        const chunk = data.slice(i, i + 1000);
        const { error } = await supabase.from('sku_new').upsert(chunk, { onConflict: 'id' });
        if (error) throw error;
      }

      addToast(`Berhasil upload ${data.length} SKU New!`, 'success');
      setBulkSkuNewInput('');
      setShowBulkSkuNew(false);
      fetchSkuNew();
    } catch (e: any) {
      addToast('Error upload: ' + e.message, 'error');
    } finally {
      setIsGenerating(false);
    }
  };

  const filteredSkuNew = useMemo(() => {
    return skuNewList.filter(s =>
      (s.id || '').toLowerCase().includes(skuNewSearch.toLowerCase()) ||
      (s.sku || '').toLowerCase().includes(skuNewSearch.toLowerCase())
    );
  }, [skuNewList, skuNewSearch]);

  const filteredMasterAll = useMemo(() => {
    return allInventoryMaster.filter(m =>
      (m.shelfId || '').toLowerCase().includes(masterAllSearch.toLowerCase()) ||
      (m.sku || '').toLowerCase().includes(masterAllSearch.toLowerCase())
    );
  }, [allInventoryMaster, masterAllSearch]);

  const totalMasterAllPages = Math.ceil(filteredMasterAll.length / itemsPerPage);
  const paginatedMasterAll = filteredMasterAll.slice((masterAllPage - 1) * itemsPerPage, masterAllPage * itemsPerPage);

  // Helper Excel Export
  const exportToExcel = (data: any[], fileName: string, sheetName = 'Sheet1') => {
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
    XLSX.writeFile(wb, `${fileName}.xlsx`);
  };

  // --- Master All Handlers ---
  const handleExportMasterAll = (onlySelected = false) => {
    const dataToExport = onlySelected
      ? allInventoryMaster.filter(m => selectedMasterAll.has(`${m.shelfId}__${m.sku}`))
      : filteredMasterAll;
    if (dataToExport.length === 0) {
      addToast('Tidak ada data Master All untuk diexport', 'info');
      return;
    }
    const mapped = dataToExport.map((m, idx) => ({
      No: idx + 1,
      'Rak & ID': m.shelfId,
      'Kode SKU': m.sku
    }));
    exportToExcel(mapped, `Master_SKU_All_${new Date().toISOString().slice(0, 10)}`, 'Master SKU All');
    addToast(`Berhasil export ${mapped.length} data Master SKU All!`, 'success');
  };

  const handleFileImportMasterAll = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsGenerating(true);
    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array' });
      const firstSheet = wb.Sheets[wb.SheetNames[0]];
      const rows: any[] = XLSX.utils.sheet_to_json(firstSheet, { header: 1 });

      const parsedData: { shelf_id: string; sku: string }[] = [];
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        if (!row || row.length === 0) continue;
        const col1 = String(row[0] || '').trim();
        const col2 = String(row[1] || '').trim();
        if (i === 0 && (col1.toLowerCase().includes('rak') || col1.toLowerCase().includes('shelf') || col1.toLowerCase().includes('no'))) {
          continue;
        }
        if (col1 && col2) {
          parsedData.push({
            shelf_id: col1.toUpperCase(),
            sku: col2.toUpperCase()
          });
        }
      }

      if (parsedData.length === 0) throw new Error("Tidak ada data Rak & SKU yang ditemukan di dalam file Excel");

      for (let i = 0; i < parsedData.length; i += 500) {
        const chunk = parsedData.slice(i, i + 500);
        const { error } = await supabase.from('sku_all_master_new').upsert(chunk, { onConflict: 'shelf_id,sku' });
        if (error) throw error;
      }

      addToast(`Berhasil import ${parsedData.length} data Master All dari Excel!`, 'success');
      onRefresh();
    } catch (err: any) {
      addToast('Gagal import Excel: ' + err.message, 'error');
    } finally {
      setIsGenerating(false);
      e.target.value = '';
    }
  };

  const handleBulkMasterUpload = async () => {
    if (!bulkMasterInput.trim()) return;
    setIsGenerating(true);
    try {
      const lines = bulkMasterInput.split('\n').map(l => l.trim()).filter(l => l);
      const data = lines.map(line => {
        const parts = line.split(/[\t,]+|\s{2,}/);
        if (parts.length >= 2) return { shelf_id: parts[0].trim().toUpperCase(), sku: parts[1].trim().toUpperCase() };
        return null;
      }).filter(Boolean) as { shelf_id: string, sku: string }[];

      if (data.length === 0) throw new Error("Format tidak valid. Gunakan format: Rak & ID [Tab/Koma/Spasi] Kode SKU");

      for (let i = 0; i < data.length; i += 500) {
        const chunk = data.slice(i, i + 500);
        const { error } = await supabase.from('sku_all_master_new').upsert(chunk, { onConflict: 'shelf_id,sku' });
        if (error) throw error;
      }

      addToast(`Berhasil upload ${data.length} master data!`, 'success');
      setBulkMasterInput('');
      setShowBulkMasterExcel(false);
      setShowBulkMasterText(false);
      onRefresh();
    } catch (e: any) {
      addToast('Error upload: ' + e.message, 'error');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleClearAllMaster = async () => {
    if (!window.confirm('PERINGATAN: Apakah Anda yakin ingin MENGHAPUS SEMUA data di tabel Master SKU All?')) return;
    setIsGenerating(true);
    setGenStatusText('Mengosongkan tabel Master SKU All secara bertahap...');
    try {
      let hasMore = true;
      let totalDeleted = 0;
      while (hasMore) {
        const { data, error } = await supabase
          .from('sku_all_master_new')
          .select('id, shelf_id, sku')
          .limit(500);

        if (error) throw error;
        if (!data || data.length === 0) {
          hasMore = false;
          break;
        }

        const ids = data.map(r => r.id).filter(Boolean);
        if (ids.length > 0) {
          const { error: delError } = await supabase
            .from('sku_all_master_new')
            .delete()
            .in('id', ids);
          if (delError) throw delError;
          totalDeleted += ids.length;
        } else {
          for (const item of data) {
            await supabase
              .from('sku_all_master_new')
              .delete()
              .match({ shelf_id: item.shelf_id, sku: item.sku });
            totalDeleted++;
          }
        }

        setGenStatusText(`Menghapus ${totalDeleted.toLocaleString('id-ID')} data...`);
        await new Promise(r => setTimeout(r, 60));
      }

      addToast(`Seluruh data Master SKU All (${totalDeleted.toLocaleString('id-ID')} baris) berhasil dikosongkan!`, 'success');
      onRefresh();
    } catch (e: any) {
      console.error(e);
      addToast('Gagal mengosongkan data: ' + e.message, 'error');
    } finally {
      setIsGenerating(false);
      setGenStatusText('');
    }
  };

  const handleSaveSingleMaster = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!masterForm.shelfId || !masterForm.sku) return;
    try {
      if (editingMasterItem) {
        if (editingMasterItem.oldShelfId !== masterForm.shelfId || editingMasterItem.oldSku !== masterForm.sku) {
          if (editingMasterItem.id) {
            await supabase.from('sku_all_master_new').delete().eq('id', editingMasterItem.id);
          } else {
            await supabase.from('sku_all_master_new').delete().match({ shelf_id: editingMasterItem.oldShelfId, sku: editingMasterItem.oldSku });
          }
        }
      }

      const { error } = await supabase.from('sku_all_master_new').upsert({
        shelf_id: masterForm.shelfId.trim().toUpperCase(),
        sku: masterForm.sku.trim().toUpperCase()
      }, { onConflict: 'shelf_id,sku' });

      if (error) throw error;

      addToast(editingMasterItem ? 'Data Master berhasil diperbarui!' : 'Data Master berhasil ditambahkan!', 'success');
      setMasterForm({ shelfId: '', sku: '' });
      setEditingMasterItem(null);
      onRefresh();
    } catch (err: any) {
      addToast('Gagal menyimpan: ' + err.message, 'error');
    }
  };

  const handleDeleteSingleMaster = async (m: { id?: string, shelfId: string, sku: string }) => {
    if (!window.confirm(`Hapus data ${m.shelfId} - ${m.sku}?`)) return;
    try {
      if (m.id) {
        const { error } = await supabase.from('sku_all_master_new').delete().eq('id', m.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('sku_all_master_new').delete().match({ shelf_id: m.shelfId, sku: m.sku });
        if (error) throw error;
      }
      addToast('Data berhasil dihapus', 'success');
      onRefresh();
    } catch (err: any) {
      addToast('Gagal menghapus: ' + err.message, 'error');
    }
  };

  const handleDeleteSelectedMaster = async (keys: string[]) => {
    if (!window.confirm(`Hapus ${keys.length} data terpilih?`)) return;
    try {
      setIsGenerating(true);
      for (let i = 0; i < keys.length; i += 50) {
        const chunk = keys.slice(i, i + 50);
        for (const key of chunk) {
          const [shelf_id, sku] = key.split('__');
          await supabase.from('sku_all_master_new').delete().match({ shelf_id, sku });
        }
      }
      addToast(`${keys.length} data berhasil dihapus`, 'success');
      setSelectedMasterAll(new Set());
      onRefresh();
    } catch (err: any) {
      addToast('Gagal menghapus data terpilih: ' + err.message, 'error');
    } finally {
      setIsGenerating(false);
    }
  };

  const toggleSelectAllPageMaster = (checked: boolean) => {
    const newSet = new Set(selectedMasterAll);
    paginatedMasterAll.forEach(m => {
      const key = `${m.shelfId}__${m.sku}`;
      if (checked) newSet.add(key);
      else newSet.delete(key);
    });
    setSelectedMasterAll(newSet);
  };

  const toggleSelectAllTotalMaster = () => {
    const allKeys = filteredMasterAll.map(m => `${m.shelfId}__${m.sku}`);
    const isAllSelected = allKeys.every(k => selectedMasterAll.has(k));
    if (isAllSelected) {
      setSelectedMasterAll(new Set());
    } else {
      setSelectedMasterAll(new Set(allKeys));
    }
  };

  const [selectedMappingStage, setSelectedMappingStage] = useState<MappingStageKey>(activeMappingStage);
  const [isSavingMappingStage, setIsSavingMappingStage] = useState(false);
  const [pendingMappingStage, setPendingMappingStage] = useState<MappingStageKey | null>(null);
  const [stageMeta, setStageMeta] = useState<{ updatedAt: string | null; updatedBy: string | null }>({
    updatedAt: null,
    updatedBy: null
  });
  const [stageHistory, setStageHistory] = useState<any[]>([]);
  const [isStageHistoryLoading, setIsStageHistoryLoading] = useState(false);

  React.useEffect(() => {
    setSelectedMappingStage(activeMappingStage);
  }, [activeMappingStage]);

  const loadStageMeta = async () => {
    try {
      const { data } = await supabase
        .from('app_settings')
        .select('settings, updated_at, updated_by')
        .eq('id', 'active_mapping_stage')
        .maybeSingle();
      const settings = (data?.settings || {}) as any;
      setStageMeta({
        updatedAt: settings.updated_at || data?.updated_at || null,
        updatedBy: settings.updated_by || data?.updated_by || null
      });
    } catch (e) {
      console.error('Gagal memuat meta tahap aktif:', e);
    }
  };

  const loadStageHistory = async () => {
    setIsStageHistoryLoading(true);
    try {
      const { data, error } = await supabase
        .from('activity_logs')
        .select('*')
        .eq('action_type', 'UPDATE_MAPPING_STAGE')
        .order('created_at', { ascending: false })
        .limit(10);
      if (error) throw error;
      setStageHistory(data || []);
    } catch (e) {
      console.error('Gagal memuat riwayat tahap:', e);
    } finally {
      setIsStageHistoryLoading(false);
    }
  };

  React.useEffect(() => {
    if (activeSubTab === 'stages') {
      loadStageMeta();
      loadStageHistory();
    }
  }, [activeSubTab]);

  const applyMappingStage = async (targetStage: MappingStageKey) => {
    const prevStage = selectedMappingStage;
    const stamp = new Date().toISOString();
    setIsSavingMappingStage(true);
    setSelectedMappingStage(targetStage);
    setPendingMappingStage(null);
    try {
      const { error } = await supabase.from('app_settings').upsert({
        id: 'active_mapping_stage',
        settings: {
          stage: targetStage,
          updated_at: stamp,
          updated_by: user?.email || 'admin'
        },
        updated_at: stamp,
        updated_by: user?.email || 'admin'
      });
      if (error) throw error;
      await logActivity('UPDATE_MAPPING_STAGE', 'app_settings', 'active_mapping_stage', { stage: prevStage }, { stage: targetStage });
      setStageMeta({ updatedAt: stamp, updatedBy: user?.email || 'admin' });
      addToast(`Tujuan pemetaan semua operator diubah ke ${getStageLabel(targetStage)}`, 'success');
      loadStageHistory();
      onRefresh();
    } catch (e: any) {
      setSelectedMappingStage(prevStage);
      addToast('Gagal mengubah tahap pemetaan aktif: ' + e.message, 'error');
    } finally {
      setIsSavingMappingStage(false);
    }
  };

  const handleChangeActiveMappingStage = (targetStage: MappingStageKey) => {
    if (targetStage === selectedMappingStage || isSavingMappingStage) return;
    setPendingMappingStage(targetStage);
  };

  React.useEffect(() => {
    if (!pendingMappingStage) return;
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSavingMappingStage) setPendingMappingStage(null);
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [pendingMappingStage, isSavingMappingStage]);

  const stageCounts: Record<MappingStageKey, number> = {
    inventory: inventory.length,
    inventory2: inventory2.length,
    inventory3: inventory3.length,
    inventory4: inventory4.length,
    inventory5: inventory5.length
  };

  const activeStageIndex = MAPPING_STAGE_OPTIONS.indexOf(selectedMappingStage);
  const isLastStage = activeStageIndex >= MAPPING_STAGE_OPTIONS.length - 1;
  const nextStageKey = isLastStage
    ? selectedMappingStage
    : MAPPING_STAGE_OPTIONS[activeStageIndex + 1];

  const handleToggleStage = async (stageKey: string, currentValue: boolean) => {
    try {
      const newSettings = { ...stageSettings, [stageKey]: !currentValue };
      const { error } = await supabase.from('app_settings').upsert({ id: 'stage_visibility', settings: newSettings });
      if (error) throw error;
      const displayName = stageKey === 'all_master' ? 'Semua Data' : stageKey === 'verifications' ? 'Verifikasi Staff' : `Tahap ${stageKey.replace('inventory', '') || '1'}`;
      addToast(`${displayName} ${!currentValue ? 'diaktifkan' : 'dinonaktifkan'}`, 'info');
      onRefresh();
    } catch (e: any) {
      addToast('Gagal update pengaturan: ' + e.message, 'error');
    }
  };

  // --- Mode Pemetaan: Manual vs Otomatis (ID & Rak bergulir) ---
  const [mappingMode, setMappingMode] = useState<'manual' | 'auto'>('manual');
  const [autoForm, setAutoForm] = useState({
    prefix: 'A1',
    // start & max disimpan sebagai teks supaya bisa dikosongkan (kosong = pakai default)
    start: '1',
    max: '3000',
    pad: 2,
    prefixes: 'A1, A2, A3, A4, A5'
  });
  const [isLoadingMappingMode, setIsLoadingMappingMode] = useState(false);
  const [isSavingMappingMode, setIsSavingMappingMode] = useState(false);

  const loadMappingMode = async () => {
    setIsLoadingMappingMode(true);
    try {
      const { data } = await supabase
        .from('app_settings')
        .select('settings')
        .eq('id', 'mapping_mode')
        .maybeSingle();
      const settings = (data?.settings || {}) as any;
      const auto = (settings.auto || {}) as any;
      setMappingMode(settings.mode === 'auto' ? 'auto' : 'manual');
      setAutoForm({
        prefix: typeof auto.prefix === 'string' && auto.prefix.trim() ? auto.prefix.trim().toUpperCase() : 'A1',
        start: Number.isFinite(Number(auto.start)) ? String(Math.max(1, Math.round(Number(auto.start)))) : '1',
        max: Number.isFinite(Number(auto.max)) ? String(Math.max(1, Math.round(Number(auto.max)))) : '3000',
        pad: Number.isFinite(Number(auto.pad)) ? Math.min(4, Math.max(1, Math.round(Number(auto.pad)))) : 2,
        prefixes: Array.isArray(auto.prefixes) && auto.prefixes.length
          ? auto.prefixes.join(', ')
          : 'A1, A2, A3, A4, A5'
      });
    } catch (e) {
      console.error('Gagal memuat mode pemetaan:', e);
    } finally {
      setIsLoadingMappingMode(false);
    }
  };

  const buildAutoSettings = () => {
    const prefix = autoForm.prefix.trim().toUpperCase() || 'A1';
    // Kolom kosong = pakai default (mulai 1, maks 3000), bukan dipaksa jadi 1
    const start = Math.min(99999, Math.max(1, Math.round(Number(autoForm.start) || 1)));
    const max = Math.min(99999, Math.max(start, Math.round(Number(autoForm.max) || Math.max(start, 3000))));
    const pad = Math.min(4, Math.max(1, Math.round(Number(autoForm.pad) || 2)));
    const prefixes = Array.from(new Set([
      prefix,
      ...autoForm.prefixes.split(',').map(p => p.trim().toUpperCase()).filter(Boolean)
    ]));
    return { prefix, start, max, pad, prefixes };
  };

  // Rak tertinggi yang sudah terpakai per prefix DI TAHAP YANG SEDANG AKTIF.
  // Dipakai untuk memberi tahu admin kalau batas "Maks rak" berada di bawah rak
  // yang sudah tersimpan, karena stasiun pemetaan akan melanjutkan dari situ.
  const autoUsage = useMemo(() => {
    const sources: Record<string, InventoryItem[]> = {
      inventory,
      inventory2,
      inventory3,
      inventory4,
      inventory5
    };
    const rows = sources[activeMappingStage] || [];
    const byPrefix = new Map<string, number>();
    rows.forEach(item => {
      const { zonePart, rackNum } = parseShelfSlot(item.shelfId || '');
      if (!zonePart || !Number.isFinite(rackNum)) return;
      if (rackNum > (byPrefix.get(zonePart) ?? 0)) byPrefix.set(zonePart, rackNum);
    });
    return byPrefix;
  }, [inventory, inventory2, inventory3, inventory4, inventory5, activeMappingStage]);

  const autoPreview = useMemo(() => {
    const { prefix, start, max, pad } = buildAutoSettings();
    const fmt = (value: number) => String(value).padStart(pad, '0');
    const highestUsed = autoUsage.get(prefix) ?? 0;
    const effectiveMax = Math.max(max, highestUsed + 1);
    return {
      prefix,
      max,
      first: `${prefix}-${fmt(start)}`,
      last: `${prefix}-${fmt(max)}`,
      effectiveLast: `${prefix}-${fmt(effectiveMax)}`,
      total: max - start + 1,
      highestUsed,
      overLimit: highestUsed >= max
    };
  }, [autoForm, autoUsage]);

  const saveMappingMode = async (nextMode: 'manual' | 'auto') => {
    if (isSavingMappingMode) return;
    const stamp = new Date().toISOString();
    const auto = buildAutoSettings();
    // Jaga agar "Maks rak" tidak tersimpan di bawah rak yang sudah terpakai:
    // stasiun pemetaan tetap harus bisa bergulir dari rak tertinggi di tahap aktif.
    // Nilainya dipulihkan ke anggaran standar 3000, sama seperti skrip SQL mapping_mode.
    const highestUsed = autoUsage.get(auto.prefix) ?? 0;
    const maxRaised = nextMode === 'auto' && highestUsed >= auto.max;
    if (maxRaised) auto.max = Math.min(99999, Math.max(highestUsed + 1, 3000));
    const prevSnapshot = { mode: mappingMode, auto: autoForm };
    setIsSavingMappingMode(true);
    try {
      const { error } = await supabase.from('app_settings').upsert({
        id: 'mapping_mode',
        settings: {
          mode: nextMode,
          auto,
          updated_at: stamp,
          updated_by: user?.email || 'admin'
        },
        updated_at: stamp,
        updated_by: user?.email || 'admin'
      });
      if (error) throw error;
      await logActivity('UPDATE_MAPPING_MODE', 'app_settings', 'mapping_mode', prevSnapshot, { mode: nextMode, auto });
      setMappingMode(nextMode);
      setAutoForm({
        prefix: auto.prefix,
        start: String(auto.start),
        max: String(auto.max),
        pad: auto.pad,
        prefixes: auto.prefixes.join(', ')
      });
      addToast(
        nextMode === 'auto'
          ? 'Mode pemetaan otomatis aktif (ID & Rak bergulir)'
          : 'Mode pemetaan manual aktif',
        'success'
      );
      if (maxRaised) {
        addToast(
          `Maks rak dinaikkan ke ${auto.max} karena prefix ${auto.prefix} sudah memakai rak sampai ${highestUsed}.`,
          'info'
        );
      }
      onRefresh();
    } catch (e: any) {
      addToast('Gagal menyimpan mode pemetaan: ' + e.message, 'error');
    } finally {
      setIsSavingMappingMode(false);
    }
  };

  React.useEffect(() => {
    if (activeSubTab === 'settings' || activeSubTab === 'stages') loadMappingMode();
  }, [activeSubTab]);

  // --- Inventory Logic ---
  const [exportTarget, setExportTarget] = useState<'inventory' | 'inventory2' | 'inventory3' | 'inventory4' | 'inventory5'>(() => {
    try {
      const saved = localStorage.getItem('vault_admin_stage');
      if (saved && ['inventory', 'inventory2', 'inventory3', 'inventory4', 'inventory5'].includes(saved)) {
        return saved as any;
      }
    } catch (e) { }
    return 'inventory';
  });

  const handleStageSelect = (target: 'inventory' | 'inventory2' | 'inventory3' | 'inventory4' | 'inventory5') => {
    setExportTarget(target);
    try {
      localStorage.setItem('vault_admin_stage', target);
    } catch (e) { }
    setSelectedInv(new Set());
    setInvPage(1);
  };

  // Tujuan import mengikuti tab tahap yang sedang dibuka. Pemilih Tujuan di
  // panel import tetap bisa menimpanya sebelum menyimpan.
  React.useEffect(() => {
    setImportTarget(exportTarget);
  }, [exportTarget]);

  const activeInventory = exportTarget === 'inventory' ? inventory : exportTarget === 'inventory2' ? inventory2 : exportTarget === 'inventory3' ? inventory3 : exportTarget === 'inventory4' ? inventory4 : inventory5;

  const formatLocalDate = (d: Date) => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const filteredInv = useMemo(() => {
    return (activeInventory || []).filter(item => {
      // 1. Text Search Filter
      if (invSearch.trim()) {
        const q = invSearch.toLowerCase().trim();
        const matchesText = (
          (item.shelfId || '').toLowerCase().includes(q) ||
          (item.sku || '').toLowerCase().includes(q) ||
          (item.userEmail || '').toLowerCase().includes(q)
        );
        if (!matchesText) return false;
      }

      // 2. Date Filter (Tunggal & Rentang Tanggal)
      if (invStartDate || invEndDate) {
        if (!item.timestamp) return false;
        const itemDate = new Date(item.timestamp);
        if (isNaN(itemDate.getTime())) return false;

        const itemDateStr = formatLocalDate(itemDate);

        if (invStartDate && !invEndDate) {
          // Tanggal Tunggal
          if (itemDateStr !== invStartDate) return false;
        } else if (invStartDate && invEndDate) {
          // Rentang Tanggal
          const start = invStartDate <= invEndDate ? invStartDate : invEndDate;
          const end = invStartDate <= invEndDate ? invEndDate : invStartDate;
          if (itemDateStr < start || itemDateStr > end) return false;
        } else if (!invStartDate && invEndDate) {
          // Hanya Tanggal Akhir
          if (itemDateStr !== invEndDate) return false;
        }
      }

      return true;
    });
  }, [activeInventory, invSearch, invStartDate, invEndDate]);

  const totalInvPages = Math.ceil(filteredInv.length / itemsPerPage);
  const paginatedInv = filteredInv.slice((invPage - 1) * itemsPerPage, invPage * itemsPerPage);

  const toggleSelectAllPageInv = () => {
    const newSet = new Set(selectedInv);
    const allSelected = paginatedInv.length > 0 && paginatedInv.every(i => newSet.has(i.id));
    if (allSelected) {
      paginatedInv.forEach(i => newSet.delete(i.id));
    } else {
      paginatedInv.forEach(i => newSet.add(i.id));
    }
    setSelectedInv(newSet);
  };

  const toggleSelectAllTotalInv = () => {
    const isAllSelected = filteredInv.length > 0 && filteredInv.every(i => selectedInv.has(i.id));
    if (isAllSelected) {
      setSelectedInv(new Set());
    } else {
      setSelectedInv(new Set(filteredInv.map(i => i.id)));
    }
  };

  const handleDeleteFilteredInv = async () => {
    const itemsToDelete = selectedInv.size > 0
      ? filteredInv.filter(i => selectedInv.has(i.id))
      : filteredInv;

    if (itemsToDelete.length === 0) {
      return addToast('Tidak ada data terfilter untuk dihapus.', 'info');
    }

    const stageNum = exportTarget === 'inventory' ? '1' : exportTarget === 'inventory2' ? '2' : exportTarget === 'inventory3' ? '3' : exportTarget === 'inventory4' ? '4' : '5';
    const hasSelection = selectedInv.size > 0;
    const confirmMessage = hasSelection
      ? `PERINGATAN: Hapus ${itemsToDelete.length.toLocaleString('id-ID')} data pemetaan terpilih pada Tahap ${stageNum}? Tindakan ini tidak dapat dibatalkan.`
      : `PERINGATAN: Hapus ${itemsToDelete.length.toLocaleString('id-ID')} data pemetaan yang sedang terfilter pada Tahap ${stageNum}? Tindakan ini tidak dapat dibatalkan.`;

    if (!window.confirm(confirmMessage)) return;

    setIsDeletingInv(true);
    try {
      const ids = itemsToDelete.map(i => i.id);
      for (let i = 0; i < ids.length; i += 200) {
        const chunk = ids.slice(i, i + 200);
        const { error } = await supabase.from(exportTarget).delete().in('id', chunk);
        if (error) throw error;
      }

      await logActivity('DELETE_BULK', exportTarget, `${ids.length}_items`, null, { count: ids.length, stage: exportTarget });

      addToast(`Berhasil menghapus ${itemsToDelete.length.toLocaleString('id-ID')} data pemetaan!`, 'success');
      setSelectedInv(new Set());
      onRefresh();
    } catch (err: any) {
      console.error("Gagal menghapus:", err);
      addToast('Gagal menghapus data: ' + err.message, 'error');
    } finally {
      setIsDeletingInv(false);
    }
  };

  const openEditInvModal = (item: any) => {
    const parts = (item.shelfId || '').split('-');
    let idPart = '';
    let rakPart = '';
    let kemasanPart = '';

    if (parts.length >= 3) {
      idPart = parts[0];
      rakPart = parts[1];
      kemasanPart = parts.slice(2).join('-');
    } else if (parts.length === 2) {
      idPart = parts[0];
      rakPart = parts[1];
    } else {
      idPart = parts[0] || '';
    }

    setEditingInvItem({
      id: item.id,
      shelfId: item.shelfId,
      sku: item.sku,
      userEmail: item.userEmail,
      editHistory: item.editHistory || item.edit_history || []
    });
    setEditInvForm({
      idPart,
      rakPart,
      kemasanPart,
      sku: item.sku || ''
    });
  };

  const handleSaveInvEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingInvItem) return;
    if (!editInvForm.idPart.trim() || !editInvForm.rakPart.trim() || !editInvForm.sku.trim()) {
      addToast('Harap lengkapi Kolom ID, Rak, dan SKU.', 'error');
      return;
    }

    const kemasanClean = editInvForm.kemasanPart.trim().toUpperCase();
    const newShelf = kemasanClean
      ? `${editInvForm.idPart.trim()}-${editInvForm.rakPart.trim()}-${kemasanClean}`.toUpperCase()
      : `${editInvForm.idPart.trim()}-${editInvForm.rakPart.trim()}`.toUpperCase();
    const newSku = editInvForm.sku.trim();

    setIsSavingInvEdit(true);
    try {
      const existingHistory = Array.isArray(editingInvItem.editHistory) ? editingInvItem.editHistory : [];
      const historyEntry = {
        edited_at: new Date().toISOString(),
        edited_by: user?.email || 'admin',
        previous_user: editingInvItem.userEmail || 'unknown',
        previous_shelf: editingInvItem.shelfId,
        new_shelf: newShelf,
        previous_sku: editingInvItem.sku,
        new_sku: newSku
      };
      const updatedHistory = [historyEntry, ...existingHistory];

      const { error } = await supabase
        .from(exportTarget)
        .update({
          shelf_id: newShelf,
          sku: newSku,
          sub_type: kemasanClean || null,
          user_email: user?.email,
          edit_history: updatedHistory
        })
        .eq('id', editingInvItem.id);

      if (error) throw error;

      await logActivity('UPDATE_MAPPING_ITEM', exportTarget, newShelf, editingInvItem, {
        ...editingInvItem,
        shelf_id: newShelf,
        sku: newSku,
        user_email: user?.email,
        edit_history: updatedHistory
      });

      addToast('Data pemetaan berhasil diperbarui & email penginput diperbarui!', 'success');
      setEditingInvItem(null);
      onRefresh();
    } catch (err: any) {
      addToast('Gagal memperbarui data: ' + err.message, 'error');
    } finally {
      setIsSavingInvEdit(false);
    }
  };

  const handleDeleteSingleInv = async (item: any) => {
    const stageNum = exportTarget === 'inventory' ? '1' : exportTarget === 'inventory2' ? '2' : exportTarget === 'inventory3' ? '3' : exportTarget === 'inventory4' ? '4' : '5';
    if (!window.confirm(`Hapus baris data pemetaan ini dari Tahap ${stageNum}?\n\nKoordinat Rak: ${item.shelfId}\nSKU: ${item.sku}\nPenginput: ${item.userEmail}`)) {
      return;
    }

    try {
      const { error } = await supabase.from(exportTarget).delete().eq('id', item.id);
      if (error) throw error;

      await logActivity('DELETE_ITEM', exportTarget, item.shelfId, item, { stage: exportTarget });
      addToast('Baris data pemetaan berhasil dihapus!', 'success');
      onRefresh();
    } catch (err: any) {
      addToast('Gagal menghapus data: ' + err.message, 'error');
    }
  };

  const handleExportInv = (mode: 'page' | 'all') => {
    let dataToExport = mode === 'page' ? paginatedInv : filteredInv;

    if (dataToExport.length === 0) return addToast('Tidak ada data.', 'error');

    if (selectedInv.size > 0 && mode === 'all') {
      const selectedFiltered = filteredInv.filter(i => selectedInv.has(i.id));
      if (selectedFiltered.length > 0) dataToExport = selectedFiltered;
    } else if (selectedInv.size > 0 && mode === 'page') {
      const selectedFiltered = paginatedInv.filter(i => selectedInv.has(i.id));
      if (selectedFiltered.length > 0) dataToExport = selectedFiltered;
    }

    const ws = XLSX.utils.json_to_sheet(dataToExport.map(i => ({
      'Waktu Input': new Date(i.timestamp).toLocaleString('id-ID'),
      'Koordinat Rak': i.shelfId,
      'SKU': i.sku,
      'Penginput (Email)': i.userEmail
    })));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, mode === 'page' ? 'Ekspor Per Hal' : 'Ekspor Semua');
    const stageNum = exportTarget === 'inventory' ? '1' : exportTarget === 'inventory2' ? '2' : exportTarget === 'inventory3' ? '3' : exportTarget === 'inventory4' ? '4' : '5';
    XLSX.writeFile(wb, `Data_Pemetaan_Rak_Tahap_${stageNum}.xlsx`);
  };

  // --- Import Data Pemetaan ---
  // Tujuan import mengikuti tahap yang dipilih di tab Pemetaan & Ekspor,
  // dan masih bisa dipindah lewat pemilih Tujuan di panel import.
  const parseImportRows = (rawRows: string[][], fileName: string): ImportPreview => {
    const rows: ImportRow[] = [];
    const skipped: { line: number; reason: string }[] = [];
    const seenShelf = new Set<string>();
    const seenSku = new Set<string>();

    // Kolom dipetakan dari header bila ada, supaya urutan kolom bebas dan
    // file hasil ekspor (Waktu Input | Koordinat Rak | SKU | Penginput)
    // tidak salah kolom.
    let columns: ImportColumnMap | null = null;
    const headerIndex = rawRows.findIndex(cells => {
      const cleaned = (cells || []).map(c => String(c ?? '').trim());
      return cleaned.some(Boolean);
    });
    if (headerIndex !== -1) {
      columns = resolveImportColumns((rawRows[headerIndex] || []).map(c => String(c ?? '').trim()));
    }

    rawRows.forEach((cells, idx) => {
      const line = idx + 1;
      const cleaned = (cells || []).map(c => String(c ?? '').trim());
      if (cleaned.every(c => !c)) return;
      if (idx === headerIndex && (columns || isHeaderRow(cleaned))) return;

      const idIndex = columns ? columns.idCustom : 0;
      const skuIndex = columns ? columns.sku : 1;
      const lokasiIndex = columns ? columns.lokasiRak : 2;
      const subTypeIndex = columns ? columns.subType : -1;

      const idRaw = idIndex >= 0 ? cleaned[idIndex] || '' : '';
      const skuRaw = cleaned[skuIndex] || '';
      const lokasiRaw = lokasiIndex >= 0 ? cleaned[lokasiIndex] || '' : '';

      if (!skuRaw || !lokasiRaw) {
        skipped.push({ line, reason: 'Kolom SKU atau Lokasi Rak kosong' });
        return;
      }

      const sku = skuRaw.toUpperCase();
      let shelfId: string;
      let subType: string | null = null;

      if (idRaw) {
        // Format utama: Lokasi Rak di depan, ID Custom di belakang (contoh A1-103-PCS).
        shelfId = normalizeShelfId(`${lokasiRaw}-${idRaw}`);
        if (subTypeIndex >= 0 && cleaned[subTypeIndex]) {
          subType = cleaned[subTypeIndex].toUpperCase() || null;
        }
      } else {
        // File lama/hasil ekspor: koordinat sudah berupa shelf_id utuh.
        shelfId = normalizeShelfId(lokasiRaw);
        const parts = splitShelfId(shelfId);
        if (!parts.idPart || !parts.rakPart) {
          skipped.push({ line, reason: `Lokasi "${lokasiRaw}" belum berformat ID-Rak` });
          return;
        }
        subType = (cleaned[subTypeIndex] || parts.subType || '').toUpperCase() || null;
      }

      if (seenShelf.has(shelfId)) {
        skipped.push({ line, reason: `Koordinat ${shelfId} dobel di dalam file` });
        return;
      }
      if (seenSku.has(sku)) {
        skipped.push({ line, reason: `SKU ${sku} dobel di dalam file` });
        return;
      }

      seenShelf.add(shelfId);
      seenSku.add(sku);
      rows.push({
        shelf_id: shelfId,
        sku,
        sub_type: subType,
        line,
        id_custom: idRaw ? normalizeShelfId(idRaw) : '',
        lokasi_rak: normalizeShelfId(lokasiRaw)
      });
    });

    return { rows, skipped, fileName };
  };

  const handleDownloadImportTemplate = () => {
    const templateRows = [
      { 'ID Custom': '107-PCS', 'Kode SKU': 'MATHSET-MS-421', 'Lokasi Rak': 'A12' },
      { 'ID Custom': '108-BOX', 'Kode SKU': 'BUKU-TULIS-SIDU-38', 'Lokasi Rak': 'A13' },
      { 'ID Custom': '109-PACK', 'Kode SKU': 'SPIDOL-SNOWMAN-HITAM', 'Lokasi Rak': 'B2' }
    ];

    const ws = XLSX.utils.json_to_sheet(templateRows, {
      header: ['ID Custom', 'Kode SKU', 'Lokasi Rak']
    });
    ws['!cols'] = [{ wch: 18 }, { wch: 30 }, { wch: 14 }];

    // Catatan ditaruh di sheet terpisah supaya baris contoh tetap bisa
    // dihapus operator tanpa ikut menghapus instruksinya.
    const notes = XLSX.utils.aoa_to_sheet([
      ['Catatan Format Import Pemetaan'],
      [''],
      ['Kolom A', 'ID Custom', 'Wajib. Kode unik barang, contoh 107-PCS.'],
      ['Kolom B', 'Kode SKU', 'Wajib. Kode barang persis seperti di master SKU, contoh MATHSET-MS-421.'],
      ['Kolom C', 'Lokasi Rak', 'Wajib. Posisi rak, contoh A12.'],
      [''],
      ['Hasil simpan', 'Koordinat', 'Lokasi Rak ditaruh di depan lalu ID Custom, dipisah tanda hubung, contoh A12-107-PCS.'],
      [''],
      ['Baris di sheet Template Import hanya contoh. Ganti dengan data asli sebelum mengunggah.'],
      ['Satu rak hanya untuk satu SKU. Baris dengan rak atau SKU yang sudah terdaftar di Tahap 1-5 akan dilewati.']
    ]);
    notes['!cols'] = [{ wch: 14 }, { wch: 20 }, { wch: 90 }];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Template Import');
    XLSX.utils.book_append_sheet(wb, notes, 'Catatan');
    XLSX.writeFile(wb, IMPORT_TEMPLATE_FILE_NAME);
  };

  const handleCopyImportSample = async () => {
    try {
      await navigator.clipboard.writeText(IMPORT_TEXT_SAMPLE);
      setImportTextCopied(true);
      window.setTimeout(() => setImportTextCopied(false), 2000);
    } catch (err: any) {
      addToast('Gagal menyalin contoh: ' + err.message, 'error');
    }
  };

  const handleImportTextFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      setImportTextValue(text);
      addToast(`${file.name} dimuat. Tekan Pratinjau Data Teks untuk memeriksa.`, 'info');
    } catch (err: any) {
      addToast('Gagal membaca file teks: ' + err.message, 'error');
    } finally {
      e.target.value = '';
    }
  };

  const handlePreviewTextImport = () => {
    setImportResult(null);
    const rawLines = importTextValue.split(/\r?\n/);
    const rawRows = rawLines.map(line => splitImportTextLine(line));
    const preview = parseImportRows(rawRows, 'Tempel Teks');
    if (preview.rows.length === 0) {
      setImportPreview(null);
      addToast(
        preview.skipped.length > 0
          ? `Tidak ada baris valid. ${preview.skipped.length} baris dilewati. Periksa ID Custom, Kode SKU, dan Lokasi Rak.`
          : 'Tidak ada baris yang bisa dibaca. Tempel data dengan format ID_CUSTOM;KODE_SKU;LOKASI_RAK.',
        'error'
      );
      return;
    }
    setImportPreview(preview);
  };

  const handleImportFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportResult(null);
    setIsImporting(true);
    setImportProgress('Membaca file...');
    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array' });
      const firstSheet = wb.Sheets[wb.SheetNames[0]];
      if (!firstSheet) throw new Error('File tidak punya sheet yang bisa dibaca');
      const rawRows: any[][] = XLSX.utils.sheet_to_json(firstSheet, { header: 1, blankrows: false });
      const preview = parseImportRows(rawRows, file.name);
      if (preview.rows.length === 0) {
        throw new Error('Tidak ada baris valid. Pastikan kolom A berisi ID Custom, kolom B Kode SKU, dan kolom C Lokasi Rak.');
      }
      setImportPreview(preview);
    } catch (err: any) {
      setImportPreview(null);
      addToast('Gagal membaca file: ' + err.message, 'error');
    } finally {
      setIsImporting(false);
      setImportProgress('');
      e.target.value = '';
    }
  };

  const handleRunImport = async () => {
    if (!importPreview || importPreview.rows.length === 0) return;

    const targetTable = importTarget;
    const targetLabel = getStageLabel(targetTable);

    if (!window.confirm(
      `Import ${importPreview.rows.length.toLocaleString('id-ID')} baris ke ${targetLabel} (tabel ${targetTable})?\n\n` +
      `Baris yang koordinat rak atau SKU-nya sudah ada di Tahap 1-5 akan dilewati, bukan ditimpa.`
    )) return;

    setIsImporting(true);
    setImportResult(null);
    try {
      // Kumpulan data yang sudah ada di semua tahap, dipakai untuk menolak
      // duplikat dengan aturan yang sama seperti Stasiun Pemetaan:
      // satu SKU hanya boleh ada di satu rak, dan satu rak hanya satu SKU.
      setImportProgress('Memeriksa data yang sudah ada...');
      const existingShelf = new Set<string>();
      const existingSku = new Set<string>();
      for (const table of MAPPING_STAGE_OPTIONS) {
        const { data, error } = await supabase.from(table).select('shelf_id, sku');
        if (error) throw error;
        (data || []).forEach(row => {
          const shelf = normalizeShelfId(row.shelf_id || '');
          if (shelf) existingShelf.add(shelf);
          const sku = String(row.sku || '').trim().toUpperCase();
          if (sku) existingSku.add(sku);
        });
      }

      const toInsert: { shelf_id: string; sku: string; qty: number; user_email: string; sub_type: string | null }[] = [];
      let skippedDuplicate = 0;
      importPreview.rows.forEach(row => {
        if (existingShelf.has(row.shelf_id) || existingSku.has(row.sku)) {
          skippedDuplicate++;
          return;
        }
        existingShelf.add(row.shelf_id);
        existingSku.add(row.sku);
        toInsert.push({
          shelf_id: row.shelf_id,
          sku: row.sku,
          qty: 1,
          user_email: user?.email || 'admin',
          sub_type: row.sub_type
        });
      });

      let inserted = 0;
      for (let i = 0; i < toInsert.length; i += IMPORT_CHUNK_SIZE) {
        const chunk = toInsert.slice(i, i + IMPORT_CHUNK_SIZE);
        setImportProgress(`Menyimpan ${Math.min(i + chunk.length, toInsert.length).toLocaleString('id-ID')} dari ${toInsert.length.toLocaleString('id-ID')} baris...`);
        const { error } = await supabase.from(targetTable).insert(chunk);
        if (error) throw error;
        inserted += chunk.length;
      }

      await logActivity('IMPORT_MAPPING', targetTable, `${inserted}_rows`, null, {
        file: importPreview.fileName,
        inserted,
        skipped_duplicate: skippedDuplicate,
        skipped_invalid: importPreview.skipped.length,
        stage: targetTable
      });

      setImportResult({
        inserted,
        skippedDuplicate,
        skippedInvalid: importPreview.skipped.length,
        table: targetTable
      });

      if (inserted > 0) {
        addToast(`${inserted.toLocaleString('id-ID')} baris masuk ke ${targetLabel}.`, 'success');
      } else {
        addToast(`Tidak ada baris baru untuk ${targetLabel}. Semua sudah terdaftar.`, 'info');
      }
      setImportPreview(null);
      onRefresh();
    } catch (err: any) {
      addToast('Import gagal: ' + err.message, 'error');
    } finally {
      setIsImporting(false);
      setImportProgress('');
    }
  };

  const handleCancelImport = () => {
    setImportPreview(null);
    setImportResult(null);
  };

  // --- SKU Logic ---
  const filteredSkus = useMemo(() => {
    return skuMaster.filter(s =>
      s.skuCode.toLowerCase().includes(skuSearch.toLowerCase()) ||
      s.description.toLowerCase().includes(skuSearch.toLowerCase())
    );
  }, [skuMaster, skuSearch]);

  const totalSkuPages = Math.ceil(filteredSkus.length / itemsPerPage);
  const paginatedSkus = filteredSkus.slice((skuPage - 1) * itemsPerPage, skuPage * itemsPerPage);


  // --- Duplicate SKU Handlers & Computations ---
  const handleSaveDuplicateConfig = async () => {
    if (duplicateStages.length === 0) {
      addToast('Pilih minimal satu tahap untuk dimonitor.', 'error');
      return;
    }
    setIsSavingDupConfig(true);
    try {
      const { error } = await supabase.from('app_settings').upsert({
        id: 'duplicate_sku_config',
        settings: {
          stages: duplicateStages,
          updated_at: new Date().toISOString(),
          updated_by: user?.email || 'admin'
        }
      });
      if (error) throw error;
      addToast('Pengaturan tahap monitoring duplikat berhasil disimpan universal!', 'success');
      onRefresh();
    } catch (err: any) {
      addToast('Gagal menyimpan pengaturan: ' + err.message, 'error');
    } finally {
      setIsSavingDupConfig(false);
    }
  };

  const toggleDuplicateStage = (stageKey: string) => {
    setDuplicateStages(prev => {
      if (prev.includes(stageKey)) {
        if (prev.length === 1) {
          addToast('Minimal satu tahap harus tetap aktif.', 'info');
          return prev;
        }
        return prev.filter(s => s !== stageKey);
      } else {
        return [...prev, stageKey];
      }
    });
  };

  // Kalkulasi Duplikat SKU (SKU sama tapi koordinat rak beda)
  const duplicateItems = useMemo(() => {
    const itemsWithStage: {
      id: string;
      shelfId: string;
      sku: string;
      userEmail: string;
      timestamp: string;
      _stageTable: string;
      _stageLabel: string;
      editHistory?: any[];
    }[] = [];

    if (duplicateStages.includes('inventory')) {
      inventory.forEach(i => itemsWithStage.push({ ...i, _stageTable: 'inventory', _stageLabel: 'Tahap 1' }));
    }
    if (duplicateStages.includes('inventory2')) {
      inventory2.forEach(i => itemsWithStage.push({ ...i, _stageTable: 'inventory2', _stageLabel: 'Tahap 2' }));
    }
    if (duplicateStages.includes('inventory3')) {
      inventory3.forEach(i => itemsWithStage.push({ ...i, _stageTable: 'inventory3', _stageLabel: 'Tahap 3' }));
    }
    if (duplicateStages.includes('inventory4')) {
      inventory4.forEach(i => itemsWithStage.push({ ...i, _stageTable: 'inventory4', _stageLabel: 'Tahap 4' }));
    }
    if (duplicateStages.includes('inventory5')) {
      inventory5.forEach(i => itemsWithStage.push({ ...i, _stageTable: 'inventory5', _stageLabel: 'Tahap 5' }));
    }

    // Kelompokkan per SKU (case-insensitive & trimmed)
    const skuGroups = new Map<string, typeof itemsWithStage>();
    for (const it of itemsWithStage) {
      const key = (it.sku || '').trim().toLowerCase();
      if (!key) continue;
      if (!skuGroups.has(key)) {
        skuGroups.set(key, []);
      }
      skuGroups.get(key)!.push(it);
    }

    // Duplikat: Muncul di lebih dari 1 koordinat rak unik
    const results: typeof itemsWithStage = [];
    skuGroups.forEach((group) => {
      const uniqueShelves = new Set(group.map(g => (g.shelfId || '').trim().toUpperCase()));
      if (uniqueShelves.size > 1) {
        results.push(...group);
      }
    });

    // Urutkan berdasarkan SKU lalu waktu terbaru
    return results.sort((a, b) => {
      const cmp = (a.sku || '').localeCompare(b.sku || '', 'id-ID');
      if (cmp !== 0) return cmp;
      return new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
    });
  }, [duplicateStages, inventory, inventory2, inventory3, inventory4, inventory5]);

  const filteredDuplicates = useMemo(() => {
    const q = duplicateSearch.trim().toLowerCase();
    if (!q) return duplicateItems;
    return duplicateItems.filter(item =>
      (item.sku || '').toLowerCase().includes(q) ||
      (item.shelfId || '').toLowerCase().includes(q) ||
      (item.userEmail || '').toLowerCase().includes(q)
    );
  }, [duplicateItems, duplicateSearch]);

  const paginatedDuplicates = useMemo(() => {
    const start = (duplicatePage - 1) * itemsPerPage;
    return filteredDuplicates.slice(start, start + itemsPerPage);
  }, [filteredDuplicates, duplicatePage]);

  const totalDuplicatePages = Math.ceil(filteredDuplicates.length / itemsPerPage) || 1;

  const openEditDuplicate = (item: any) => {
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
    setEditingDupItem({
      id: item.id,
      shelfId: item.shelfId,
      sku: item.sku,
      userEmail: item.userEmail,
      _stageTable: item._stageTable,
      _stageLabel: item._stageLabel,
      editHistory: item.editHistory || item.edit_history || []
    });
    setEditDupForm({
      idPart,
      rakPart,
      kemasanPart,
      sku: item.sku
    });
  };

  const handleSaveDuplicateEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDupItem) return;
    if (!editDupForm.idPart.trim() || !editDupForm.rakPart.trim() || !editDupForm.sku.trim()) {
      addToast('Harap lengkapi Kolom ID, Rak, dan SKU.', 'error');
      return;
    }

    const kemasanClean = editDupForm.kemasanPart.trim().toUpperCase();
    const newShelf = kemasanClean
      ? `${editDupForm.idPart.trim()}-${editDupForm.rakPart.trim()}-${kemasanClean}`.toUpperCase()
      : `${editDupForm.idPart.trim()}-${editDupForm.rakPart.trim()}`.toUpperCase();
    const newSku = editDupForm.sku.trim();

    setIsSavingDupEdit(true);
    try {
      const existingHistory = Array.isArray(editingDupItem.editHistory) ? editingDupItem.editHistory : [];
      const historyEntry = {
        edited_at: new Date().toISOString(),
        edited_by: user?.email || 'admin',
        previous_user: editingDupItem.userEmail || 'unknown',
        previous_shelf: editingDupItem.shelfId,
        new_shelf: newShelf,
        previous_sku: editingDupItem.sku,
        new_sku: newSku
      };
      const updatedHistory = [historyEntry, ...existingHistory];

      const { error } = await supabase
        .from(editingDupItem._stageTable)
        .update({
          shelf_id: newShelf,
          sku: newSku,
          sub_type: kemasanClean || null,
          user_email: user?.email, // Kolom user terupdate ke email yang merevisi!
          edit_history: updatedHistory
        })
        .eq('id', editingDupItem.id);

      if (error) throw error;

      await logActivity('UPDATE_DUPLICATE_REVISION', editingDupItem._stageTable, newShelf, editingDupItem, {
        ...editingDupItem,
        shelf_id: newShelf,
        sku: newSku,
        user_email: user?.email,
        edit_history: updatedHistory
      });

      addToast('Data pemetaan duplikat berhasil direvisi & email penginput diperbarui!', 'success');
      setEditingDupItem(null);
      onRefresh();
    } catch (err: any) {
      addToast('Gagal merevisi data: ' + err.message, 'error');
    } finally {
      setIsSavingDupEdit(false);
    }
  };

  const handleDeleteDuplicate = async (item: any) => {
    if (!window.confirm(`Hapus data pemetaan ini dari ${item._stageLabel}?\nLokasi Rak: ${item.shelfId}\nSKU: ${item.sku}`)) {
      return;
    }
    try {
      const { error } = await supabase.from(item._stageTable).delete().eq('id', item.id);
      if (error) throw error;
      await logActivity('DELETE_DUPLICATE', item._stageTable, item.shelfId, item, null);
      addToast('Data duplikat berhasil dihapus!', 'success');
      onRefresh();
    } catch (err: any) {
      addToast('Gagal menghapus data: ' + err.message, 'error');
    }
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

  // --- Log Fetching ---
  React.useEffect(() => {
    if (activeSubTab === 'logs') {
      fetchLogs();
      const channel = supabase
        .channel('public:activity_logs')
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'activity_logs' }, (payload) => {
          setLogs(prev => [payload.new, ...prev]);
        })
        .subscribe();
      return () => { supabase.removeChannel(channel); };
    }
  }, [activeSubTab]);

  const fetchLogs = async () => {
    setIsLogsLoading(true);
    try {
      const { data, error } = await supabase
        .from('activity_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(200);
      if (error) throw error;
      setLogs(data || []);
    } catch (e: any) {
      addToast('Gagal memuat log: ' + e.message, 'error');
    } finally {
      setIsLogsLoading(false);
    }
  };

  const pushSqlHistory = (query: string) => {
    const trimmed = query.trim();
    if (!trimmed) return;
    setSqlHistory(prev => {
      const next = [{ query: trimmed, at: new Date().toISOString() }, ...prev.filter(item => item.query.trim() !== trimmed)].slice(
        0,
        SQL_HISTORY_LIMIT
      );
      try {
        localStorage.setItem(SQL_HISTORY_KEY, JSON.stringify(next));
      } catch (e) {
        console.error('Gagal menyimpan riwayat SQL:', e);
      }
      return next;
    });
  };

  const executeSql = async (queryText: string) => {
    setPendingSql(null);
    setIsSqlLoading(true);
    setSqlResult(null);
    setSqlLastRun(null);
    const startedAt = performance.now();
    try {
      const { data, error } = await supabase.rpc('exec_sql', { query_text: queryText });
      if (error) throw error;
      const durationMs = Math.round(performance.now() - startedAt);
      const rowCount = Array.isArray(data) ? data.length : null;
      setSqlResult({ success: true, data, query: queryText });
      setSqlLastRun({ durationMs, rowCount });
      pushSqlHistory(queryText);
      logActivity('SQL_EXEC', 'sql_editor', `sql_${Date.now()}`, null, {
        query: queryText.slice(0, 2000),
        rows: rowCount,
        duration_ms: durationMs
      });
      addToast('Query berhasil dijalankan', 'success');
    } catch (e: any) {
      const durationMs = Math.round(performance.now() - startedAt);
      setSqlResult({ success: false, error: e.message, query: queryText });
      setSqlLastRun({ durationMs, rowCount: null });
      pushSqlHistory(queryText);
      logActivity('SQL_EXEC', 'sql_editor', `sql_${Date.now()}`, { query: queryText.slice(0, 2000) }, { error: e.message });
      addToast('Terjadi kesalahan SQL: ' + e.message, 'error');
    } finally {
      setIsSqlLoading(false);
    }
  };

  const requestSqlRun = (queryOverride?: string) => {
    const queryText = (queryOverride ?? sqlQuery).trim();
    if (!queryText || isSqlLoading) return;
    if (isDangerousSql(queryText)) {
      setPendingSql(queryText);
      return;
    }
    executeSql(queryText);
  };

  const runFromEditor = () => {
    const editor = sqlEditorRef.current;
    if (editor && editor.selectionEnd > editor.selectionStart) {
      const selected = editor.value.slice(editor.selectionStart, editor.selectionEnd);
      if (selected.trim()) {
        requestSqlRun(selected);
        return;
      }
    }
    requestSqlRun();
  };

  const applySqlTemplate = (query: string) => {
    setSqlQuery(query);
    addToast('Template dimuat ke editor', 'info');
  };

  const sqlTable = useMemo(() => {
    const data = sqlResult?.data;
    if (!Array.isArray(data) || data.length === 0) return null;
    const firstRow = data[0];
    if (!firstRow || typeof firstRow !== 'object' || Array.isArray(firstRow)) return null;
    const columns = Array.from(new Set(data.flatMap((row: any) => Object.keys(row || {}))));
    return { columns, rows: data.slice(0, SQL_RESULT_ROW_LIMIT), total: data.length };
  }, [sqlResult]);

  const downloadSqlResult = (format: 'json' | 'csv' | 'xlsx') => {
    const data = sqlResult?.data;
    if (data === null || data === undefined) return;
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    try {
      if (format === 'xlsx') {
        if (!sqlTable) throw new Error('Hasil bukan tabel, gunakan format JSON');
        exportToExcel(sqlTable.rows, `SQL_Hasil_${stamp}`, 'Hasil Query');
      } else if (format === 'csv') {
        if (!sqlTable) throw new Error('Hasil bukan tabel, gunakan format JSON');
        const escapeCell = (value: any) => `"${String(value ?? '').replace(/"/g, '""')}"`;
        const lines = [
          sqlTable.columns.map(escapeCell).join(','),
          ...sqlTable.rows.map((row: any) => sqlTable.columns.map(column => escapeCell(row?.[column])).join(','))
        ];
        const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `SQL_Hasil_${stamp}.csv`;
        link.click();
        URL.revokeObjectURL(url);
      } else {
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `SQL_Hasil_${stamp}.json`;
        link.click();
        URL.revokeObjectURL(url);
      }
      addToast(`Hasil query diunduh sebagai ${format.toUpperCase()}`, 'success');
    } catch (e: any) {
      addToast('Gagal mengunduh hasil: ' + e.message, 'error');
    }
  };

  const filteredLogs = useMemo(() => {
    return logs.filter(l =>
      l.user_email.toLowerCase().includes(logSearch.toLowerCase()) ||
      l.table_name.toLowerCase().includes(logSearch.toLowerCase()) ||
      l.action_type.toLowerCase().includes(logSearch.toLowerCase()) ||
      l.record_id.toLowerCase().includes(logSearch.toLowerCase())
    );
  }, [logs, logSearch]);

  const handleAddSku = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!skuForm.skuCode) return;
    try {
      const oldSku = editingSku ? skuMaster.find(s => s.skuCode === editingSku) : null;

      const { error } = await supabase.from('sku_master').upsert({
        sku_code: skuForm.skuCode.toUpperCase(),
        description: skuForm.description || ''
      });
      if (error) throw error;

      await logActivity(
        editingSku ? 'UPDATE' : 'INSERT',
        'sku_master',
        skuForm.skuCode,
        oldSku ? { sku_code: oldSku.skuCode, description: oldSku.description } : null,
        { sku_code: skuForm.skuCode, description: skuForm.description }
      );

      addToast(editingSku ? 'SKU diperbarui' : 'SKU berhasil ditambahkan', 'success');
      setSkuForm({ skuCode: '', description: '' });
      setEditingSku(null);
    } catch (error: any) {
      addToast('Gagal menyimpan SKU: ' + error.message, 'error');
    }
  };

  const handleExportSkus = (onlySelected = false) => {
    const dataToExport = onlySelected
      ? skuMaster.filter(s => selectedSkus.has(s.skuCode))
      : filteredSkus;
    if (dataToExport.length === 0) {
      addToast('Tidak ada data SKU untuk diexport', 'info');
      return;
    }
    const mapped = dataToExport.map((s, idx) => ({
      No: idx + 1,
      'No / ID': s.skuCode,
      'Kode SKU': s.description || s.skuCode
    }));
    exportToExcel(mapped, `Master_SKU_${new Date().toISOString().slice(0, 10)}`, 'Master SKU');
    addToast(`Berhasil export ${mapped.length} data Master SKU!`, 'success');
  };

  const handleFileImportSku = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsGenerating(true);
    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array' });
      const firstSheet = wb.Sheets[wb.SheetNames[0]];
      const rows: any[] = XLSX.utils.sheet_to_json(firstSheet, { header: 1 });

      const parsedData: { sku_code: string; description: string }[] = [];
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        if (!row || row.length === 0) continue;
        const col1 = String(row[0] || '').trim();
        const col2 = String(row[1] || '').trim();
        if (i === 0 && (col1.toLowerCase().includes('sku') || col1.toLowerCase().includes('kode') || col1.toLowerCase().includes('no'))) {
          continue;
        }
        if (col1) {
          parsedData.push({
            sku_code: col1.toUpperCase(),
            description: col2 || ''
          });
        }
      }

      if (parsedData.length === 0) throw new Error("Tidak ada data SKU yang ditemukan di dalam file Excel");

      const uniqueData = Array.from(new Map(parsedData.map(item => [item.sku_code, item])).values());
      for (let i = 0; i < uniqueData.length; i += 500) {
        const chunk = uniqueData.slice(i, i + 500);
        const { error } = await supabase.from('sku_master').upsert(chunk);
        if (error) throw error;
      }

      addToast(`Berhasil import ${uniqueData.length} Master SKU dari Excel!`, 'success');
      onRefresh();
    } catch (err: any) {
      addToast('Gagal import Excel SKU: ' + err.message, 'error');
    } finally {
      setIsGenerating(false);
      e.target.value = '';
    }
  };

  const handleBulkAddSku = async () => {
    if (!bulkSkuInput.trim()) return;

    setIsGenerating(true);
    try {
      const lines = bulkSkuInput.split('\n').filter(line => line.trim());
      const dataToUpsert = lines.map(line => {
        const parts = line.split(/[\t,]+|\s{2,}/);
        return {
          sku_code: parts[0].trim().toUpperCase(),
          description: parts[1] ? parts[1].trim() : ''
        };
      });

      const uniqueData = Array.from(new Map(dataToUpsert.map(item => [item.sku_code, item])).values());

      for (let i = 0; i < uniqueData.length; i += 500) {
        const chunk = uniqueData.slice(i, i + 500);
        const { error } = await supabase.from('sku_master').upsert(chunk);
        if (error) throw error;
      }

      addToast(`${uniqueData.length} SKU berhasil diimpor!`, 'success');
      setBulkSkuInput('');
      setShowBulkSkuExcel(false);
      setShowBulkSkuText(false);
      onRefresh();
    } catch (error: any) {
      addToast('Gagal impor massal: ' + error.message, 'error');
    } finally {
      setIsGenerating(false);
    }
  };


  const deleteSkus = async (ids: string[]) => {
    if (!window.confirm(`Hapus ${ids.length} SKU?`)) return;
    try {
      for (const id of ids) {
        const oldData = skuMaster.find(s => s.skuCode === id);
        await logActivity('DELETE', 'sku_master', id, oldData, null);
      }
      const { error } = await supabase.from('sku_master').delete().in('sku_code', ids);
      if (error) throw error;
      addToast(`${ids.length} SKU dihapus`, 'success');
      setSelectedSkus(new Set());
      onRefresh();
    } catch (error: any) {
      addToast('Gagal menghapus SKU: ' + error.message, 'error');
    }
  };

  // --- Rack Logic (2 Kolom: ID & RAK) ---
  const filteredRacks = useMemo(() => {
    return racksMaster.filter(r =>
      (r.rackCode || '').toLowerCase().includes(rackSearch.toLowerCase()) ||
      (r.id || '').toLowerCase().includes(rackSearch.toLowerCase()) ||
      (r.rak || '').toLowerCase().includes(rackSearch.toLowerCase())
    );
  }, [racksMaster, rackSearch]);

  const totalRackPages = Math.ceil(filteredRacks.length / itemsPerPage);
  const paginatedRacks = filteredRacks.slice((rackPage - 1) * itemsPerPage, rackPage * itemsPerPage);

  const handleAddRack = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rackForm.id.trim() || !rackForm.rak.trim()) {
      addToast('Harap isi Kolom ID dan Kolom Rak.', 'error');
      return;
    }
    const finalCode = `${rackForm.id.trim()}-${rackForm.rak.trim()}`.toUpperCase();
    try {
      const oldRack = editingRack ? racksMaster.find(r => r.rackCode === editingRack) : null;

      const { error } = await supabase.from('racks_master').upsert({
        rack_code: finalCode,
        area: rackForm.id.trim().toUpperCase(),
        "column": rackForm.rak.trim(),
        level: ''
      });
      if (error) throw error;

      await logActivity(
        editingRack ? 'UPDATE' : 'INSERT',
        'racks_master',
        finalCode,
        oldRack ? { rack_code: oldRack.rackCode, id: oldRack.id, rak: oldRack.rak } : null,
        { rack_code: finalCode, id: rackForm.id, rak: rackForm.rak }
      );

      addToast(editingRack ? 'Rak diperbarui' : 'Rak berhasil ditambahkan', 'success');
      setRackForm({ rackCode: '', id: '', rak: '' });
      setEditingRack(null);
      onRefresh();
    } catch (error: any) {
      addToast('Gagal menyimpan Rak: ' + error.message, 'error');
    }
  };

  const handleBulkAddRacks = async () => {
    if (!bulkRackInput.trim()) return;
    setIsGenerating(true);
    try {
      const lines = bulkRackInput.split('\n').map(l => l.trim()).filter(l => l);
      const data = lines.map(line => {
        const parts = line.split(/[\t, ]+|\s{2,}/);
        if (parts.length >= 2) {
          const id = parts[0].trim().toUpperCase();
          const rak = parts[1].trim();
          return {
            rack_code: `${id}-${rak}`,
            area: id,
            "column": rak,
            level: ''
          };
        } else if (parts.length === 1 && line.includes('-')) {
          const sub = line.split('-');
          return {
            rack_code: line.trim().toUpperCase(),
            area: sub[0].trim().toUpperCase(),
            "column": sub.slice(1).join('-').trim(),
            level: ''
          };
        }
        return null;
      }).filter(Boolean);

      if (data.length === 0) throw new Error("Format tidak valid. Gunakan format: ID [TAB/Spasi] Rak (Contoh: A1 01 atau A1-01)");

      for (let i = 0; i < data.length; i += 500) {
        const chunk = data.slice(i, i + 500);
        const { error } = await supabase.from('racks_master').upsert(chunk);
        if (error) throw error;
      }

      addToast(`Berhasil upload ${data.length} Master Rak!`, 'success');
      setBulkRackInput('');
      setShowBulkRack(false);
      onRefresh();
    } catch (e: any) {
      addToast('Error upload Rak: ' + e.message, 'error');
    } finally {
      setIsGenerating(false);
    }
  };

  const deleteRacks = async (ids: string[]) => {
    if (!window.confirm(`Hapus ${ids.length} Rak?`)) return;
    try {
      const chunkSize = 500;
      for (let i = 0; i < ids.length; i += chunkSize) {
        const chunk = ids.slice(i, i + chunkSize);

        for (const id of chunk) {
          const oldData = racksMaster.find(r => r.rackCode === id);
          await logActivity('DELETE', 'racks_master', id, oldData, null);
        }

        const { error } = await supabase.from('racks_master').delete().in('rack_code', chunk);
        if (error) throw error;
      }

      addToast(`${ids.length} Rak dihapus`, 'success');
      setSelectedRacks(new Set());
      onRefresh();
    } catch (error: any) {
      addToast('Gagal menghapus Rak: ' + error.message, 'error');
    }
  };

  const handleClearAllRacks = async () => {
    if (!window.confirm('PERINGATAN: Apakah Anda yakin ingin MENGHAPUS SEMUA data di tabel Master Rak?')) return;
    setIsGenerating(true);
    setGenStatusText('Mengosongkan tabel Master Rak secara bertahap...');
    try {
      let hasMore = true;
      let totalDeleted = 0;
      while (hasMore) {
        // Fetch up to 500 rack codes
        const { data, error } = await supabase
          .from('racks_master')
          .select('rack_code')
          .limit(500);

        if (error) throw error;
        if (!data || data.length === 0) {
          hasMore = false;
          break;
        }

        const rackCodes = data.map(r => r.rack_code).filter(Boolean);
        if (rackCodes.length === 0) {
          hasMore = false;
          break;
        }

        const { error: delError } = await supabase
          .from('racks_master')
          .delete()
          .in('rack_code', rackCodes);

        if (delError) throw delError;

        totalDeleted += rackCodes.length;
        setGenStatusText(`Menghapus ${totalDeleted.toLocaleString('id-ID')} data rak...`);
        await new Promise(r => setTimeout(r, 60));
      }

      addToast(`Seluruh data Master Rak (${totalDeleted.toLocaleString('id-ID')} baris) berhasil dikosongkan!`, 'success');
      onRefresh();
    } catch (e: any) {
      console.error(e);
      addToast('Gagal mengosongkan Master Rak: ' + e.message, 'error');
    } finally {
      setIsGenerating(false);
      setGenStatusText('');
    }
  };

  const executeGenerateRacks = async () => {
    const ids: string[] = [];
    if (genIdType === 'ALL') {
      for (const z of ['A', 'B', 'C', 'D', 'E']) {
        for (let i = 1; i <= genIdMax; i++) ids.push(`${z}${i}`);
      }
    } else if (genIdType === 'AB') {
      for (let i = 1; i <= genIdMax; i++) ids.push(`A${i}`);
      for (let i = 1; i <= genIdMax; i++) ids.push(`B${i}`);
    } else {
      for (let i = 1; i <= genIdMax; i++) ids.push(`${genIdType}${i}`);
    }

    const startRak = Math.max(1, genRakStart);
    const endRak = Math.max(startRak, genRakEnd);
    const totalRaks = endRak - startRak + 1;
    const totalCombinations = ids.length * totalRaks;

    if (!window.confirm(`Generate ${totalCombinations.toLocaleString('id-ID')} Master Rak (${ids.length} ID x ${totalRaks.toLocaleString('id-ID')} Rak)?\nProses dilakukan bertahap (batch 500) agar aman dan tidak timeout.`)) {
      return;
    }

    setIsGenerating(true);
    setGenProgress(0);
    setGenStatusText(`Menyiapkan data (${totalCombinations.toLocaleString('id-ID')} items)...`);
    setShowGenModal(false);

    try {
      let batch: any[] = [];
      const CHUNK_SIZE = 500;
      let totalInserted = 0;

      for (const id of ids) {
        for (let r = startRak; r <= endRak; r++) {
          const rakStr = r < 10 ? `0${r}` : `${r}`;
          const rackCode = `${id}-${rakStr}`;
          batch.push({
            rack_code: rackCode,
            area: id,
            "column": rakStr,
            level: ''
          });

          if (batch.length >= CHUNK_SIZE) {
            let success = false;
            let attempts = 0;
            while (!success && attempts < 3) {
              attempts++;
              const { error } = await supabase.from('racks_master').upsert(batch);
              if (!error) {
                success = true;
              } else {
                console.warn(`Upsert attempt ${attempts} failed:`, error);
                await new Promise(res => setTimeout(res, 800 * attempts));
              }
            }
            if (!success) throw new Error(`Gagal menyimpan batch pada ID ${id} Rak ${rakStr}`);

            totalInserted += batch.length;
            batch = [];
            setGenProgress(Math.min(99, Math.round((totalInserted / totalCombinations) * 100)));
            setGenStatusText(`${totalInserted.toLocaleString('id-ID')} / ${totalCombinations.toLocaleString('id-ID')} data tersimpan (${Math.round((totalInserted / totalCombinations) * 100)}%)`);
            await new Promise(res => setTimeout(res, 50));
          }
        }
      }

      if (batch.length > 0) {
        const { error } = await supabase.from('racks_master').upsert(batch);
        if (error) throw error;
        totalInserted += batch.length;
      }

      setGenProgress(100);
      setGenStatusText(`Selesai! ${totalInserted.toLocaleString('id-ID')} data berhasil disimpan.`);
      addToast(`Selesai! Berhasil membuat ${totalInserted.toLocaleString('id-ID')} Master Rak!`, 'success');
      onRefresh();
    } catch (err: any) {
      console.error(err);
      addToast('Terjadi kesalahan saat generate: ' + err.message, 'error');
    } finally {
      setIsGenerating(false);
      setGenProgress(0);
      setGenStatusText('');
    }
  };

  // --- Select Helpers ---
  const toggleSelectAllPage = (type: 'sku' | 'rack', checked: boolean) => {
    const list = type === 'sku' ? paginatedSkus : paginatedRacks;
    const ids = list.map(i => type === 'sku' ? (i as SKUMaster).skuCode : (i as RackMaster).rackCode);
    const newSet = new Set(type === 'sku' ? selectedSkus : selectedRacks);

    ids.forEach(id => {
      if (checked) newSet.add(id);
      else newSet.delete(id);
    });

    if (type === 'sku') setSelectedSkus(newSet);
    else setSelectedRacks(newSet);
  };

  const toggleSelectAllTotal = (type: 'sku' | 'rack') => {
    const list = type === 'sku' ? filteredSkus : filteredRacks;
    const ids = list.map(i => type === 'sku' ? (i as SKUMaster).skuCode : (i as RackMaster).rackCode);

    const isAllSelected = ids.every(id => (type === 'sku' ? selectedSkus : selectedRacks).has(id));

    if (isAllSelected) {
      if (type === 'sku') setSelectedSkus(new Set());
      else setSelectedRacks(new Set());
    } else {
      if (type === 'sku') setSelectedSkus(new Set(ids));
      else setSelectedRacks(new Set(ids));
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-20">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 py-3.5 flex items-center justify-between sticky top-0 z-50">
        <div className="flex items-center gap-3">
          <div className="bg-slate-900 p-2 rounded-lg text-white">
            <Layers className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">Panel Administrasi</h1>
            <span className="text-[11px] text-slate-500 font-medium hidden sm:inline">Warehouse Vault Management System</span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => window.history.back()}
          className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
          aria-label="Kembali ke Dasbor"
        >
          <X className="w-5 h-5" />
        </button>
      </header>

      <main className="max-w-7xl mx-auto p-3 sm:p-6 lg:p-8 space-y-6 w-full">
        {/* Tabs Sub-Menu - Lebar Responsif Desktop & Mobile */}
        <div className="bg-slate-100 p-1.5 rounded-xl border border-slate-200 overflow-x-auto no-scrollbar scroll-smooth flex items-center gap-1.5 w-full">
          {[
            { id: 'inventory', label: 'Pemetaan & Ekspor' },
            { id: 'master_all', label: 'Manajemen SKU All' },
            { id: 'duplicate_sku', label: 'Duplikat SKU' },
            { id: 'stages', label: 'Tahap' },
            { id: 'sku', label: 'SKU Master' },
            { id: 'racks', label: 'Rak Master' },
            { id: 'settings', label: 'Pengaturan' },
            { id: 'logs', label: 'Log' },
            { id: 'sql', label: 'SQL Editor' },
            { id: 'sku_new', label: 'SKU New' }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveSubTab(tab.id as any)}
              className={`min-h-[44px] px-4 py-2 rounded-lg text-xs font-bold whitespace-nowrap transition-colors flex items-center justify-center ${activeSubTab === tab.id
                ? 'bg-white text-blue-700 shadow-sm border border-slate-200'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeSubTab === 'sku_new' && (
          <section className="space-y-4">
            <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Package className="w-5 h-5 text-blue-600" aria-hidden="true" />
                  {showBulkSkuNew ? 'Input Massal SKU New' : 'Daftar SKU New'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowBulkSkuNew(!showBulkSkuNew)}
                  className="min-h-[44px] text-xs font-bold bg-slate-100 px-3.5 py-2 rounded-xl hover:bg-slate-200 transition-colors text-slate-700"
                >
                  {showBulkSkuNew ? 'Tutup Input Massal' : 'Input Massal (Excel)'}
                </button>
              </div>

              {showBulkSkuNew && (
                <div className="space-y-4 mb-6 p-4 bg-slate-50 border border-slate-200 rounded-xl">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 block">Paste Data Excel (Kolom A: ID, Kolom B: SKU)</label>
                    <textarea
                      value={bulkSkuNewInput}
                      onChange={(e) => setBulkSkuNewInput(e.target.value)}
                      rows={6}
                      className="w-full px-3.5 py-3 bg-white border border-slate-300 rounded-xl focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20 outline-none font-medium placeholder:text-slate-400 resize-none font-mono text-sm"
                      placeholder="ID123&#9;SKU-001&#10;ID124&#9;SKU-002"
                    />
                  </div>
                  <div className="flex flex-col-reverse sm:flex-row justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => { setBulkSkuNewInput(''); setShowBulkSkuNew(false); }}
                      className="min-h-[44px] px-5 py-2.5 border border-slate-300 text-slate-700 hover:bg-slate-100 rounded-xl font-bold text-xs"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      onClick={handleBulkSkuNewUpload}
                      disabled={isGenerating || !bulkSkuNewInput.trim()}
                      className="min-h-[44px] bg-blue-600 hover:bg-blue-700 text-white font-bold px-6 py-2.5 rounded-xl flex items-center justify-center gap-2 text-xs disabled:opacity-50"
                    >
                      {isGenerating ? 'Memproses...' : (
                        <>
                          <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                          Simpan Massal
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-4">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                  <input
                    type="text"
                    aria-label="Cari ID atau SKU New"
                    placeholder="Cari ID atau SKU..."
                    value={skuNewSearch}
                    onChange={(e) => setSkuNewSearch(e.target.value)}
                    className="w-full min-h-[44px] pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20 outline-none text-sm font-medium"
                  />
                </div>

                <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="text-xs text-slate-700 bg-slate-50 border-b border-slate-200 uppercase">
                        <tr>
                          <th className="px-4 py-3 font-bold">ID</th>
                          <th className="px-4 py-3 font-bold">SKU</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredSkuNew.length === 0 ? (
                          <tr>
                            <td colSpan={2} className="px-4 py-8 text-center text-slate-600 font-medium text-xs">
                              {skuNewSearch
                                ? `Tidak ada data SKU New yang cocok dengan "${skuNewSearch}".`
                                : 'Belum ada data SKU New. Klik "Input Massal (Excel)" di atas untuk menambahkan data.'}
                            </td>
                          </tr>
                        ) : (
                          filteredSkuNew.map((item, idx) => (
                            <tr key={item.id + idx} className="hover:bg-slate-50 transition-colors">
                              <td className="px-4 py-3 font-mono font-bold text-slate-900 whitespace-nowrap">{item.id}</td>
                              <td className="px-4 py-3 font-medium text-slate-700 break-words">{item.sku}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        {activeSubTab === 'sku' && (
          <section className="flex flex-col-reverse gap-6">
            <input
              type="file"
              ref={skuFileInputRef}
              accept=".xlsx,.xls,.csv"
              onChange={handleFileImportSku}
              className="hidden"
            />

            <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-6 shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Package className="w-5 h-5 text-blue-600" aria-hidden="true" />
                  {editingSku ? 'Edit Data Master SKU' : (showBulkSkuExcel ? 'Import Excel Master SKU' : showBulkSkuText ? 'Import Text Master SKU' : 'Tambah Master SKU Baru')}
                </h3>
                {!editingSku && (
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => skuFileInputRef.current?.click()}
                      className="min-h-[44px] text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 px-3.5 py-2 rounded-xl hover:bg-emerald-100 transition-colors flex items-center gap-1.5"
                    >
                      <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
                      Upload File Excel
                    </button>
                    <button
                      type="button"
                      onClick={() => { setShowBulkSkuExcel(!showBulkSkuExcel); setShowBulkSkuText(false); }}
                      className={`min-h-[44px] text-xs font-bold px-3.5 py-2 rounded-xl transition-colors flex items-center gap-1.5 ${showBulkSkuExcel ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                    >
                      <Upload className="w-4 h-4" aria-hidden="true" />
                      {showBulkSkuExcel ? 'Input Tunggal' : 'Import Excel (Paste)'}
                    </button>
                    <button
                      type="button"
                      onClick={() => { setShowBulkSkuText(!showBulkSkuText); setShowBulkSkuExcel(false); }}
                      className={`min-h-[44px] text-xs font-bold px-3.5 py-2 rounded-xl transition-colors flex items-center gap-1.5 ${showBulkSkuText ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                    >
                      <FileText className="w-4 h-4" aria-hidden="true" />
                      {showBulkSkuText ? 'Input Tunggal' : 'Import Text'}
                    </button>
                  </div>
                )}
              </div>

              {showBulkSkuExcel && !editingSku ? (
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 block">
                      Paste Data dari Excel (Format: Kolom 1 = Kode SKU, Kolom 2 = Deskripsi opsional)
                    </label>
                    <textarea
                      value={bulkSkuInput}
                      onChange={(e) => setBulkSkuInput(e.target.value)}
                      rows={6}
                      className="w-full px-3.5 py-3 bg-white border border-slate-300 rounded-xl focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20 outline-none font-medium placeholder:text-slate-400 resize-none font-mono text-sm transition-colors"
                      placeholder="SKU-001&#9;Nama Barang A&#10;SKU-002&#9;Nama Barang B"
                    />
                  </div>
                  <div className="flex flex-col-reverse sm:flex-row justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => { setBulkSkuInput(''); setShowBulkSkuExcel(false); }}
                      className="min-h-[44px] px-5 py-2.5 border border-slate-300 text-slate-700 hover:bg-slate-100 rounded-xl font-bold text-xs"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      onClick={handleBulkAddSku}
                      disabled={isGenerating || !bulkSkuInput.trim()}
                      className="min-h-[44px] bg-blue-600 hover:bg-blue-700 text-white font-bold px-6 py-2.5 rounded-xl flex items-center justify-center gap-2 text-xs disabled:opacity-50"
                    >
                      {isGenerating ? 'Memproses...' : (
                        <>
                          <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                          Simpan Massal ({bulkSkuInput.split('\n').filter(l => l.trim()).length})
                        </>
                      )}
                    </button>
                  </div>
                </div>
              ) : showBulkSkuText && !editingSku ? (
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 block">
                      Paste Daftar Kode SKU (Satu baris satu kode SKU)
                    </label>
                    <textarea
                      value={bulkSkuInput}
                      onChange={(e) => setBulkSkuInput(e.target.value)}
                      rows={6}
                      className="w-full px-3.5 py-3 bg-white border border-slate-300 rounded-xl focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20 outline-none font-medium placeholder:text-slate-400 resize-none font-mono text-sm transition-colors"
                      placeholder="SKU-100&#10;SKU-200&#10;SKU-300"
                    />
                  </div>
                  <div className="flex flex-col-reverse sm:flex-row justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => { setBulkSkuInput(''); setShowBulkSkuText(false); }}
                      className="min-h-[44px] px-5 py-2.5 border border-slate-300 text-slate-700 hover:bg-slate-100 rounded-xl font-bold text-xs"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      onClick={handleBulkAddSku}
                      disabled={isGenerating || !bulkSkuInput.trim()}
                      className="min-h-[44px] bg-blue-600 hover:bg-blue-700 text-white font-bold px-6 py-2.5 rounded-xl flex items-center justify-center gap-2 text-xs disabled:opacity-50"
                    >
                      {isGenerating ? 'Memproses...' : (
                        <>
                          <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                          Simpan SKU Text ({bulkSkuInput.split('\n').filter(l => l.trim()).length})
                        </>
                      )}
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleAddSku} className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 block">Kode SKU</label>
                    <input
                      disabled={!!editingSku}
                      type="text"
                      value={skuForm.skuCode}
                      onChange={(e) => setSkuForm({ ...skuForm, skuCode: e.target.value.toUpperCase() })}
                      className="w-full min-h-[44px] px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20 outline-none font-bold placeholder:text-slate-400 disabled:opacity-60 disabled:bg-slate-100 text-sm transition-colors"
                      placeholder="CONTOH: SKU-001"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 block">Deskripsi</label>
                    <input
                      type="text"
                      value={skuForm.description}
                      onChange={(e) => setSkuForm({ ...skuForm, description: e.target.value })}
                      className="w-full min-h-[44px] px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20 outline-none font-semibold placeholder:text-slate-400 text-sm transition-colors"
                      placeholder="Nama Barang / Keterangan"
                    />
                  </div>
                  <div className="md:col-span-2 flex flex-col-reverse sm:flex-row justify-end gap-2 mt-1">
                    {editingSku && (
                      <button
                        type="button"
                        onClick={() => { setEditingSku(null); setSkuForm({ skuCode: '', description: '' }); }}
                        className="min-h-[44px] px-5 py-2.5 border border-slate-300 text-slate-700 hover:bg-slate-100 rounded-xl font-bold text-xs"
                      >
                        Batal
                      </button>
                    )}
                    <button type="submit" className="min-h-[44px] bg-blue-600 hover:bg-blue-700 text-white font-bold px-6 py-2.5 rounded-xl flex items-center justify-center gap-2 text-xs">
                      <Plus className="w-4 h-4" aria-hidden="true" />
                      {editingSku ? 'Simpan Perubahan' : 'Simpan Master'}
                    </button>
                  </div>
                </form>
              )}
            </div>

            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
              <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="relative flex-1">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4 pointer-events-none" aria-hidden="true" />
                  <input
                    type="text"
                    aria-label="Cari SKU Master"
                    placeholder="Ketik untuk mencari SKU Master..."
                    value={skuSearch}
                    onChange={(e) => setSkuSearch(e.target.value)}
                    className="w-full min-h-[44px] pl-10 pr-10 py-2 bg-white border border-slate-300 rounded-xl outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20 text-sm font-medium transition-colors"
                  />
                  {skuSearch && (
                    <button
                      type="button"
                      aria-label="Bersihkan pencarian SKU"
                      onClick={() => setSkuSearch('')}
                      className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-500 hover:text-slate-800"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-bold text-slate-600 mr-1">{filteredSkus.length} Items</span>

                  {/* Export Buttons - Always Available */}
                  {selectedSkus.size > 0 ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handleExportSkus(true)}
                        className="min-h-[44px] bg-blue-50 text-blue-700 px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border border-blue-200 hover:bg-blue-100 transition-colors"
                      >
                        <Download className="w-4 h-4" aria-hidden="true" />
                        Export Terpilih ({selectedSkus.size})
                      </button>
                      <button
                        type="button"
                        onClick={() => handleExportSkus(false)}
                        className="min-h-[44px] bg-slate-100 text-slate-700 px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 hover:bg-slate-200 transition-colors"
                      >
                        <Download className="w-4 h-4" aria-hidden="true" />
                        Export Semua ({filteredSkus.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteSkus(Array.from(selectedSkus))}
                        className="min-h-[44px] bg-red-50 text-red-700 px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border border-red-200 hover:bg-red-100 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                        Hapus ({selectedSkus.size})
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleExportSkus(false)}
                      className="min-h-[44px] bg-blue-600 text-white px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 hover:bg-blue-700 transition-colors"
                    >
                      <Download className="w-4 h-4" aria-hidden="true" />
                      Export Excel ({filteredSkus.length})
                    </button>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3.5 w-12">
                        <input
                          type="checkbox"
                          aria-label="Pilih semua SKU di halaman ini"
                          className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                          checked={paginatedSkus.length > 0 && paginatedSkus.every(s => selectedSkus.has(s.skuCode))}
                          onChange={(e) => toggleSelectAllPage('sku', e.target.checked)}
                        />
                      </th>
                      <th className="px-4 py-3.5 text-xs font-bold uppercase text-slate-600 tracking-wider">No / ID</th>
                      <th className="px-4 py-3.5 text-xs font-bold uppercase text-slate-600 tracking-wider">Kode SKU</th>
                      <th className="px-4 py-3.5 text-xs font-bold uppercase text-slate-600 tracking-wider text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {paginatedSkus.map(s => (
                      <tr key={s.skuCode} className={`transition-colors ${selectedSkus.has(s.skuCode) ? 'bg-blue-50/40' : 'hover:bg-slate-50'}`}>
                        <td className="px-4 py-3">
                          <input
                            type="checkbox"
                            aria-label={`Pilih SKU ${s.skuCode}`}
                            className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                            checked={selectedSkus.has(s.skuCode)}
                            onChange={(e) => {
                              const newSet = new Set(selectedSkus);
                              if (e.target.checked) newSet.add(s.skuCode);
                              else newSet.delete(s.skuCode);
                              setSelectedSkus(newSet);
                            }}
                          />
                        </td>
                        <td className="px-4 py-3"><span className="text-xs font-mono font-bold text-slate-600">{s.skuCode}</span></td>
                        <td className="px-4 py-3 text-sm font-bold text-slate-900 break-words">{s.description || s.skuCode}</td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button type="button" onClick={() => { setEditingSku(s.skuCode); setSkuForm(s); }} className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded-lg transition-colors" title="Edit SKU" aria-label={`Edit SKU ${s.skuCode}`}><Edit3 className="w-4 h-4" aria-hidden="true" /></button>
                            <button type="button" onClick={() => deleteSkus([s.skuCode])} className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-600 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors" title="Hapus SKU" aria-label={`Hapus SKU ${s.skuCode}`}><Trash2 className="w-4 h-4" aria-hidden="true" /></button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {paginatedSkus.length === 0 && (
                      <tr>
                        <td colSpan={4} className="px-4 py-10 text-center text-slate-600 text-xs font-medium">
                          {skuSearch ? `Tidak ada SKU Master yang cocok dengan "${skuSearch}".` : 'Belum ada data SKU Master. Tambahkan manual atau import dari Excel di formulir.'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination SKU */}
              <div className="p-3.5 sm:p-4 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toggleSelectAllTotal('sku')}
                    className="min-h-[40px] text-xs font-bold text-blue-700 hover:text-blue-800 hover:underline"
                  >
                    {filteredSkus.every(s => selectedSkus.has(s.skuCode)) ? 'Batal Pilih Semua' : 'Pilih Semua Data Master'}
                  </button>
                </div>
                <div className="flex items-center gap-1">
                  <button type="button" disabled={skuPage === 1} onClick={() => setSkuPage(1)} aria-label="Halaman pertama" className="min-w-[44px] min-h-[44px] flex items-center justify-center hover:bg-white rounded-lg disabled:opacity-30"><ChevronFirst className="w-4 h-4" aria-hidden="true" /></button>
                  <button type="button" disabled={skuPage === 1} onClick={() => setSkuPage(p => p - 1)} aria-label="Halaman sebelumnya" className="min-w-[44px] min-h-[44px] flex items-center justify-center hover:bg-white rounded-lg disabled:opacity-30"><ChevronLeft className="w-4 h-4" aria-hidden="true" /></button>
                  <span className="px-3 text-xs font-bold text-slate-700">Hal {skuPage} dari {totalSkuPages || 1}</span>
                  <button type="button" disabled={skuPage >= totalSkuPages} onClick={() => setSkuPage(p => p + 1)} aria-label="Halaman selanjutnya" className="min-w-[44px] min-h-[44px] flex items-center justify-center hover:bg-white rounded-lg disabled:opacity-30"><ChevronRight className="w-4 h-4" aria-hidden="true" /></button>
                  <button type="button" disabled={skuPage >= totalSkuPages} onClick={() => setSkuPage(totalSkuPages)} aria-label="Halaman terakhir" className="min-w-[44px] min-h-[44px] flex items-center justify-center hover:bg-white rounded-lg disabled:opacity-30"><ChevronLast className="w-4 h-4" aria-hidden="true" /></button>
                </div>
              </div>
            </div>
          </section>
        )}

        {activeSubTab === 'racks' && (
          <section className="flex flex-col-reverse gap-6">
            <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-6 shadow-sm relative overflow-hidden">
              {isGenerating && (
                <div className="absolute inset-0 bg-white/95 backdrop-blur-md z-20 flex flex-col items-center justify-center p-8 text-center">
                  <div className="w-16 h-16 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mb-4" />
                  <h4 className="text-xl font-black text-slate-900 mb-1">Sedang Memproses Generate Master Rak...</h4>
                  <p className="text-slate-500 text-sm mb-4">Proses berjalan bertahap (batch 500) agar aman dari timeout.</p>
                  {genStatusText && (
                    <div className="bg-blue-50 text-blue-700 font-extrabold text-xs px-4 py-2 rounded-xl border border-blue-100 mb-4">
                      {genStatusText}
                    </div>
                  )}
                  <div className="w-full max-w-sm bg-slate-100 h-3 rounded-full overflow-hidden border border-slate-200">
                    <motion.div
                      className="bg-blue-600 h-full"
                      initial={{ width: 0 }}
                      animate={{ width: `${genProgress}%` }}
                    />
                  </div>
                  <span className="text-xs font-black text-slate-600 mt-2 tracking-widest">{genProgress}% SELESAI</span>
                </div>
              )}

              {/* Generate Modal / Dialog */}
              {showGenModal && (
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label="Auto Generate Master Rak"
                  className="fixed inset-0 z-[100] bg-slate-900/60 flex items-center justify-center p-4"
                >
                  <div className="bg-white rounded-2xl p-5 sm:p-6 max-w-md w-full shadow-xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
                    <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 bg-blue-50 text-blue-600 rounded-xl flex items-center justify-center shrink-0">
                          <Layers className="w-5 h-5" aria-hidden="true" />
                        </div>
                        <h4 className="text-base font-bold text-slate-900">Auto Generate Master Rak</h4>
                      </div>
                      <button type="button" aria-label="Tutup modal generate rak" onClick={() => setShowGenModal(false)} className="min-w-[44px] min-h-[44px] flex items-center justify-center hover:bg-slate-100 rounded-xl text-slate-500 hover:text-slate-800">
                        <X className="w-5 h-5" aria-hidden="true" />
                      </button>
                    </div>

                    <div className="space-y-4">
                      {/* Pilihan Kolom ID */}
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-700 block">Pilihan Kolom ID</label>
                        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                          <button
                            type="button"
                            onClick={() => setGenIdType('ALL')}
                            className={`min-h-[44px] py-2 px-2.5 rounded-xl font-bold text-xs border transition-colors text-center truncate ${genIdType === 'ALL' ? 'bg-blue-600 text-white border-blue-600' : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                              }`}
                          >
                            Semua (A-E)
                          </button>
                          <button
                            type="button"
                            onClick={() => setGenIdType('AB')}
                            className={`min-h-[44px] py-2 px-2.5 rounded-xl font-bold text-xs border transition-colors text-center truncate ${genIdType === 'AB' ? 'bg-blue-600 text-white border-blue-600' : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                              }`}
                          >
                            A & B
                          </button>
                          <button
                            type="button"
                            onClick={() => setGenIdType('A')}
                            className={`min-h-[44px] py-2 px-2.5 rounded-xl font-bold text-xs border transition-colors text-center truncate ${genIdType === 'A' ? 'bg-blue-600 text-white border-blue-600' : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                              }`}
                          >
                            Hanya A
                          </button>
                          <button
                            type="button"
                            onClick={() => setGenIdType('B')}
                            className={`min-h-[44px] py-2 px-2.5 rounded-xl font-bold text-xs border transition-colors text-center truncate ${genIdType === 'B' ? 'bg-blue-600 text-white border-blue-600' : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                              }`}
                          >
                            Hanya B
                          </button>
                          <button
                            type="button"
                            onClick={() => setGenIdType('C')}
                            className={`min-h-[44px] py-2 px-2.5 rounded-xl font-bold text-xs border transition-colors text-center truncate ${genIdType === 'C' ? 'bg-blue-600 text-white border-blue-600' : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                              }`}
                          >
                            Hanya C
                          </button>
                          <button
                            type="button"
                            onClick={() => setGenIdType('D')}
                            className={`min-h-[44px] py-2 px-2.5 rounded-xl font-bold text-xs border transition-colors text-center truncate ${genIdType === 'D' ? 'bg-blue-600 text-white border-blue-600' : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                              }`}
                          >
                            Hanya D
                          </button>
                          <button
                            type="button"
                            onClick={() => setGenIdType('E')}
                            className={`min-h-[44px] py-2 px-2.5 rounded-xl font-bold text-xs border transition-colors text-center truncate ${genIdType === 'E' ? 'bg-blue-600 text-white border-blue-600' : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                              }`}
                          >
                            Hanya E
                          </button>
                        </div>
                      </div>

                      {/* Batas ID Max */}
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-700 block">Jumlah ID per Huruf (1 s/d N, max 2000)</label>
                        <input
                          type="number"
                          value={genIdMax}
                          min={1}
                          max={2000}
                          onChange={(e) => setGenIdMax(Math.max(1, parseInt(e.target.value) || 1))}
                          className="w-full min-h-[44px] px-3.5 py-2 bg-white border border-slate-300 rounded-xl font-bold text-slate-800 outline-none focus:border-blue-600 text-sm"
                        />
                      </div>

                      {/* Rentang Rak */}
                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                          <label className="text-xs font-bold text-slate-700 block">Rak Mulai Dari</label>
                          <input
                            type="number"
                            value={genRakStart}
                            min={1}
                            onChange={(e) => setGenRakStart(Math.max(1, parseInt(e.target.value) || 1))}
                            className="w-full min-h-[44px] px-3.5 py-2 bg-white border border-slate-300 rounded-xl font-bold text-slate-800 outline-none focus:border-blue-600 text-sm"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-xs font-bold text-slate-700 block">Rak Sampai Dengan</label>
                          <input
                            type="number"
                            value={genRakEnd}
                            min={genRakStart}
                            onChange={(e) => setGenRakEnd(Math.max(1, parseInt(e.target.value) || 1))}
                            className="w-full min-h-[44px] px-3.5 py-2 bg-white border border-slate-300 rounded-xl font-bold text-slate-800 outline-none focus:border-blue-600 text-sm"
                          />
                        </div>
                      </div>

                      {/* Summary Box */}
                      <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-1.5 text-xs">
                        <div className="flex justify-between text-slate-700">
                          <span>Total Kolom ID:</span>
                          <span className="font-bold text-slate-900">{genIdMax * (genIdType === 'ALL' ? 5 : genIdType === 'AB' ? 2 : 1)} ID</span>
                        </div>
                        <div className="flex justify-between text-slate-700">
                          <span>Total Kolom Rak:</span>
                          <span className="font-bold text-slate-900">{Math.max(0, genRakEnd - genRakStart + 1).toLocaleString('id-ID')} Rak ({genRakStart < 10 ? `0${genRakStart}` : genRakStart} s/d {genRakEnd})</span>
                        </div>
                        <div className="pt-2 border-t border-slate-200 flex justify-between text-sm font-bold text-blue-700">
                          <span>Total Kombinasi:</span>
                          <span>{((genIdMax * (genIdType === 'ALL' ? 5 : genIdType === 'AB' ? 2 : 1)) * Math.max(0, genRakEnd - genRakStart + 1)).toLocaleString('id-ID')} Baris</span>
                        </div>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        *Proses dijalankan secara batching (500 data/pengiriman) dengan auto-retry untuk menjamin kelancaran koneksi database.
                      </p>
                    </div>

                    <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setShowGenModal(false)}
                        className="min-h-[44px] px-5 py-2.5 border border-slate-300 text-slate-700 font-bold text-xs hover:bg-slate-50 rounded-xl"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        onClick={executeGenerateRacks}
                        className="min-h-[44px] bg-blue-600 hover:bg-blue-700 text-white font-bold px-5 py-2.5 rounded-xl text-xs flex items-center justify-center gap-2"
                      >
                        <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                        Mulai Generate
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <MapPin className="w-5 h-5 text-blue-600" aria-hidden="true" />
                  {editingRack ? 'Edit Data Master Rak' : (showBulkRack ? 'Input Massal Rak' : 'Tambah Master Rak Baru')}
                </h3>
                <div className="flex items-center gap-2 flex-wrap">
                  {!editingRack && (
                    <>
                      <button
                        type="button"
                        onClick={handleClearAllRacks}
                        className="min-h-[44px] bg-red-50 text-red-700 px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 hover:bg-red-100 transition-colors border border-red-200"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                        Kosongkan Rak
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowBulkRack(!showBulkRack)}
                        className="min-h-[44px] bg-slate-100 text-slate-700 px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 hover:bg-slate-200 transition-colors"
                      >
                        <Upload className="w-4 h-4" aria-hidden="true" />
                        {showBulkRack ? 'Input Tunggal' : 'Input Massal (Excel)'}
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowGenModal(true)}
                    className="min-h-[44px] bg-blue-600 text-white px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 hover:bg-blue-700 transition-colors"
                  >
                    <Layers className="w-4 h-4" aria-hidden="true" />
                    Auto Generate Rak
                  </button>
                </div>
              </div>

              {showBulkRack && !editingRack ? (
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 block">Paste Data Rak (Format: ID [TAB] Rak atau ID-Rak per baris, contoh: A1&#9;01 atau A1-01)</label>
                    <textarea
                      value={bulkRackInput}
                      onChange={(e) => setBulkRackInput(e.target.value)}
                      rows={6}
                      className="w-full px-3.5 py-3 bg-white border border-slate-300 rounded-xl focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20 outline-none font-medium placeholder:text-slate-400 resize-none font-mono text-sm transition-colors"
                      placeholder="A1&#9;01&#10;A1&#9;02&#10;B1&#9;01&#10;B1-02"
                    />
                  </div>
                  <div className="flex flex-col-reverse sm:flex-row justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => { setBulkRackInput(''); setShowBulkRack(false); }}
                      className="min-h-[44px] px-5 py-2.5 border border-slate-300 text-slate-700 hover:bg-slate-100 rounded-xl font-bold text-xs"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      onClick={handleBulkAddRacks}
                      disabled={isGenerating || !bulkRackInput.trim()}
                      className="min-h-[44px] bg-blue-600 hover:bg-blue-700 text-white font-bold px-6 py-2.5 rounded-xl flex items-center justify-center gap-2 text-xs disabled:opacity-50"
                    >
                      {isGenerating ? 'Memproses...' : (
                        <>
                          <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                          Simpan Massal ({bulkRackInput.split('\n').filter(l => l.trim()).length})
                        </>
                      )}
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleAddRack} className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 block">Kolom ID (Contoh: A1, A2, B1, DZ)</label>
                    <input
                      type="text"
                      value={rackForm.id}
                      onChange={(e) => setRackForm({ ...rackForm, id: e.target.value.toUpperCase() })}
                      className="w-full min-h-[44px] px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20 outline-none font-bold uppercase text-sm transition-colors"
                      placeholder="Contoh: A1"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 block">Kolom Rak (Contoh: 01, 02, 03...)</label>
                    <input
                      type="text"
                      value={rackForm.rak}
                      onChange={(e) => setRackForm({ ...rackForm, rak: e.target.value })}
                      className="w-full min-h-[44px] px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20 outline-none font-bold text-sm transition-colors"
                      placeholder="Contoh: 01"
                      required
                    />
                  </div>
                  {rackForm.id && rackForm.rak && (
                    <div className="col-span-full bg-blue-50 border border-blue-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-700">Preview ID Rak Lengkap:</span>
                      <span className="font-mono font-bold text-blue-800 bg-white px-3 py-1 rounded-lg border border-blue-200">{`${rackForm.id}-${rackForm.rak}`.toUpperCase()}</span>
                    </div>
                  )}
                  <div className="col-span-full flex flex-col-reverse sm:flex-row justify-end gap-2 mt-1">
                    {editingRack && (
                      <button
                        type="button"
                        onClick={() => { setEditingRack(null); setRackForm({ rackCode: '', id: '', rak: '' }); }}
                        className="min-h-[44px] px-5 py-2.5 border border-slate-300 text-slate-700 hover:bg-slate-100 rounded-xl font-bold text-xs"
                      >
                        Batal
                      </button>
                    )}
                    <button type="submit" className="min-h-[44px] bg-blue-600 hover:bg-blue-700 text-white font-bold px-6 py-2.5 rounded-xl flex items-center justify-center gap-2 text-xs">
                      <Plus className="w-4 h-4" aria-hidden="true" />
                      {editingRack ? 'Simpan Perubahan' : 'Simpan Master Rak'}
                    </button>
                  </div>
                </form>
              )}
            </div>

            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
              <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="relative flex-1">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4 pointer-events-none" aria-hidden="true" />
                  <input
                    type="text"
                    aria-label="Cari Rak Master"
                    placeholder="Ketik untuk mencari Rak Master (ID atau Rak)..."
                    value={rackSearch}
                    onChange={(e) => setRackSearch(e.target.value)}
                    className="w-full min-h-[44px] pl-10 pr-10 py-2 bg-white border border-slate-300 rounded-xl outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20 text-sm font-medium transition-colors"
                  />
                  {rackSearch && (
                    <button
                      type="button"
                      aria-label="Bersihkan pencarian rak"
                      onClick={() => setRackSearch('')}
                      className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-500 hover:text-slate-800"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-bold text-slate-600 mr-1">{filteredRacks.length} Master</span>
                  {selectedRacks.size > 0 && (
                    <button
                      type="button"
                      onClick={() => deleteRacks(Array.from(selectedRacks))}
                      className="min-h-[44px] bg-red-50 text-red-700 px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border border-red-200 hover:bg-red-100"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                      Hapus ({selectedRacks.size})
                    </button>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3.5 w-12">
                        <input
                          type="checkbox"
                          aria-label="Pilih semua rak di halaman ini"
                          className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                          checked={paginatedRacks.length > 0 && paginatedRacks.every(r => selectedRacks.has(r.rackCode))}
                          onChange={(e) => toggleSelectAllPage('rack', e.target.checked)}
                        />
                      </th>
                      <th className="px-4 py-3.5 text-xs font-bold uppercase text-slate-600 tracking-wider">ID Rak Lengkap</th>
                      <th className="px-4 py-3.5 text-xs font-bold uppercase text-slate-600 tracking-wider">Kolom ID</th>
                      <th className="px-4 py-3.5 text-xs font-bold uppercase text-slate-600 tracking-wider">Kolom Rak</th>
                      <th className="px-4 py-3.5 text-xs font-bold uppercase text-slate-600 tracking-wider text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {paginatedRacks.map(r => (
                      <tr key={r.rackCode} className={`transition-colors ${selectedRacks.has(r.rackCode) ? 'bg-blue-50/40' : 'hover:bg-slate-50'}`}>
                        <td className="px-4 py-3">
                          <input
                            type="checkbox"
                            aria-label={`Pilih rak ${r.rackCode}`}
                            className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                            checked={selectedRacks.has(r.rackCode)}
                            onChange={(e) => {
                              const newSet = new Set(selectedRacks);
                              if (e.target.checked) newSet.add(r.rackCode);
                              else newSet.delete(r.rackCode);
                              setSelectedRacks(newSet);
                            }}
                          />
                        </td>
                        <td className="px-4 py-3"><span className="font-mono font-bold text-blue-800 bg-blue-50 border border-blue-200 px-2.5 py-1 rounded-md text-xs whitespace-nowrap">{r.rackCode}</span></td>
                        <td className="px-4 py-3"><span className="font-bold text-slate-800 text-sm">{r.id || '-'}</span></td>
                        <td className="px-4 py-3"><span className="font-bold text-slate-800 text-sm">{r.rak || '-'}</span></td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button type="button" onClick={() => { setEditingRack(r.rackCode); setRackForm(r); setShowBulkRack(false); }} aria-label={`Edit rak ${r.rackCode}`} title="Edit Rak" className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded-lg transition-colors"><Edit3 className="w-4 h-4" aria-hidden="true" /></button>
                            <button type="button" onClick={() => deleteRacks([r.rackCode])} aria-label={`Hapus rak ${r.rackCode}`} title="Hapus Rak" className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-600 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors"><Trash2 className="w-4 h-4" aria-hidden="true" /></button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {paginatedRacks.length === 0 && (
                      <tr>
                        <td colSpan={5} className="px-4 py-10 text-center text-slate-600 text-xs font-medium">
                          {rackSearch ? `Tidak ada Rak Master yang cocok dengan "${rackSearch}".` : 'Belum ada data Rak Master. Tambahkan manual atau gunakan Auto Generate Rak.'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination Rack */}
              <div className="p-3.5 sm:p-4 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toggleSelectAllTotal('rack')}
                    className="min-h-[40px] text-xs font-bold text-blue-700 hover:text-blue-800 hover:underline"
                  >
                    {filteredRacks.every(r => selectedRacks.has(r.rackCode)) ? 'Batal Pilih Semua' : 'Pilih Semua Data Rak'}
                  </button>
                </div>
                <div className="flex items-center gap-1">
                  <button type="button" disabled={rackPage === 1} onClick={() => setRackPage(1)} aria-label="Halaman pertama" className="min-w-[44px] min-h-[44px] flex items-center justify-center hover:bg-white rounded-lg disabled:opacity-30"><ChevronFirst className="w-4 h-4" aria-hidden="true" /></button>
                  <button type="button" disabled={rackPage === 1} onClick={() => setRackPage(p => p - 1)} aria-label="Halaman sebelumnya" className="min-w-[44px] min-h-[44px] flex items-center justify-center hover:bg-white rounded-lg disabled:opacity-30"><ChevronLeft className="w-4 h-4" aria-hidden="true" /></button>
                  <span className="px-3 text-xs font-bold text-slate-700">Hal {rackPage} dari {totalRackPages || 1}</span>
                  <button type="button" disabled={rackPage >= totalRackPages} onClick={() => setRackPage(p => p + 1)} aria-label="Halaman selanjutnya" className="min-w-[44px] min-h-[44px] flex items-center justify-center hover:bg-white rounded-lg disabled:opacity-30"><ChevronRight className="w-4 h-4" aria-hidden="true" /></button>
                  <button type="button" disabled={rackPage >= totalRackPages} onClick={() => setRackPage(totalRackPages)} aria-label="Halaman terakhir" className="min-w-[44px] min-h-[44px] flex items-center justify-center hover:bg-white rounded-lg disabled:opacity-30"><ChevronLast className="w-4 h-4" aria-hidden="true" /></button>
                </div>
              </div>
            </div>
          </section>
        )}

        {activeSubTab === 'inventory' && (
          <section className="space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-sm w-full">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 flex-shrink-0 bg-blue-50 text-blue-700 border border-blue-200 rounded-lg flex items-center justify-center">
                  <Package className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">Data Pemetaan Inventaris</h2>
                  <p className="text-xs text-slate-500 font-medium">Pratinjau, Kelola, dan Ekspor Laporan Rak</p>
                </div>
              </div>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full lg:w-auto">
                <div className="grid grid-cols-5 bg-slate-100 p-1 rounded-lg w-full sm:w-auto gap-1 border border-slate-200">
                  {[
                    { key: 'inventory', label: 'Tahap 1' },
                    { key: 'inventory2', label: 'Tahap 2' },
                    { key: 'inventory3', label: 'Tahap 3' },
                    { key: 'inventory4', label: 'Tahap 4' },
                    { key: 'inventory5', label: 'Tahap 5' }
                  ].map((stage) => {
                    const isActive = exportTarget === stage.key;
                    return (
                      <button
                        key={stage.key}
                        type="button"
                        onClick={() => handleStageSelect(stage.key as any)}
                        className={`min-h-[40px] py-1.5 px-2 sm:px-3 text-xs font-bold rounded-md transition-colors text-center whitespace-nowrap ${isActive
                          ? 'bg-white text-blue-700 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                          }`}
                      >
                        {stage.label}
                      </button>
                    );
                  })}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleExportInv('page')}
                    className="min-h-[44px] flex-1 sm:flex-none flex items-center justify-center gap-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 px-3.5 py-2 rounded-lg font-bold text-xs transition-colors shadow-sm"
                  >
                    <Download className="w-4 h-4" aria-hidden="true" />
                    <span>Hal Ini</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportInv('all')}
                    className="min-h-[44px] flex-1 sm:flex-none flex items-center justify-center gap-1.5 bg-emerald-700 hover:bg-emerald-800 text-white px-4 py-2 rounded-lg font-bold text-xs transition-colors shadow-sm"
                  >
                    <Download className="w-4 h-4" aria-hidden="true" />
                    <span>Cerdas (Semua)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setImportPanelMode(importPanelMode === 'excel' ? 'closed' : 'excel')}
                    aria-pressed={importPanelMode === 'excel'}
                    aria-controls="import-mapping-panel"
                    className={`min-h-[44px] flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg font-bold text-xs transition-colors border ${importPanelMode === 'excel'
                      ? 'bg-blue-600 text-white border-blue-600 hover:bg-blue-700'
                      : 'bg-white text-blue-700 border-blue-200 hover:bg-blue-50'
                      }`}
                  >
                    <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
                    <span>Import Excel</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setImportPanelMode(importPanelMode === 'text' ? 'closed' : 'text')}
                    aria-pressed={importPanelMode === 'text'}
                    aria-controls="import-mapping-panel"
                    className={`min-h-[44px] flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg font-bold text-xs transition-colors border ${importPanelMode === 'text'
                      ? 'bg-blue-600 text-white border-blue-600 hover:bg-blue-700'
                      : 'bg-white text-blue-700 border-blue-200 hover:bg-blue-50'
                      }`}
                  >
                    <FileText className="w-4 h-4" aria-hidden="true" />
                    <span>Import Teks</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Import Data Pemetaan */}
            <div id="import-mapping-panel" className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
              <div className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-200">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-10 h-10 flex-shrink-0 bg-slate-100 text-slate-700 border border-slate-200 rounded-lg flex items-center justify-center">
                    <Upload className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-slate-900">Import Data Pemetaan</h3>
                    <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                      Pilih mode, ikuti format kolom, lalu periksa pratinjau sebelum menyimpan.
                    </p>
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row sm:items-center gap-2 shrink-0">
                  <label className="flex items-center gap-2 text-xs font-bold text-slate-700">
                    <span className="whitespace-nowrap">Tujuan</span>
                    <select
                      value={importTarget}
                      onChange={e => {
                        setImportTarget(e.target.value as MappingStageKey);
                        setImportResult(null);
                      }}
                      disabled={isImporting}
                      className="min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-800 outline-none transition-colors focus:border-blue-600 focus:ring-1 focus:ring-blue-600 disabled:opacity-50"
                    >
                      {MAPPING_STAGE_OPTIONS.map(stage => (
                        <option key={stage} value={stage}>{getStageLabel(stage)}</option>
                      ))}
                    </select>
                  </label>
                  {importPanelMode !== 'closed' && (
                    <button
                      type="button"
                      onClick={() => setImportPanelMode('closed')}
                      className="min-h-[44px] px-3 py-2 bg-white hover:bg-slate-50 text-slate-600 border border-slate-300 rounded-lg font-bold text-xs transition-colors flex items-center justify-center gap-1.5"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                      Tutup
                    </button>
                  )}
                  <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg" role="group" aria-label="Mode import">
                    <button
                      type="button"
                      aria-pressed={importPanelMode === 'excel'}
                      onClick={() => setImportPanelMode('excel')}
                      className={`min-h-[36px] px-3 py-1.5 text-xs font-bold rounded-md transition-colors whitespace-nowrap ${importPanelMode === 'excel' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                        }`}
                    >
                      Excel / CSV
                    </button>
                    <button
                      type="button"
                      aria-pressed={importPanelMode === 'text'}
                      onClick={() => setImportPanelMode('text')}
                      className={`min-h-[36px] px-3 py-1.5 text-xs font-bold rounded-md transition-colors whitespace-nowrap ${importPanelMode === 'text' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                        }`}
                    >
                      Teks / Paste
                    </button>
                  </div>
                </div>
              </div>

              {importPanelMode === 'closed' && (
                <div className="p-4 sm:p-5 space-y-2">
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Pilih <span className="font-bold text-slate-900">Import Excel</span> untuk unggah .xlsx/.xls/.csv, atau{' '}
                    <span className="font-bold text-slate-900">Import Teks</span> untuk menempel data atau mengunggah .txt.
                    Keduanya berakhir di pratinjau yang sama sebelum disimpan.
                  </p>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Tujuan penyimpanan saat ini <span className="font-bold text-slate-900">{getStageLabel(importTarget)}</span>
                    {' '}(mengikuti tab Tahap yang dipilih).
                  </p>
                </div>
              )}

              {importPanelMode === 'excel' && (
                <div className="p-4 sm:p-5 space-y-3 border-b border-slate-200">
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2">
                    <p className="text-xs font-bold text-slate-900">Format Kolom Excel</p>
                    <ul className="text-xs text-slate-700 space-y-1 leading-relaxed">
                      <li>
                        <span className="font-bold text-slate-900">Kolom A (wajib)</span> ID Custom — contoh{' '}
                        <span className="font-mono">107-PCS</span>.
                      </li>
                      <li>
                        <span className="font-bold text-slate-900">Kolom B (wajib)</span> Kode SKU — kode barang persis, contoh{' '}
                        <span className="font-mono">MATHSET-MS-421</span>.
                      </li>
                      <li>
                        <span className="font-bold text-slate-900">Kolom C (wajib)</span> Lokasi Rak — contoh{' '}
                        <span className="font-mono">A12</span>.
                      </li>
                    </ul>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Saat disimpan, Lokasi Rak ditaruh di depan lalu diikuti ID Custom, jadi koordinatnya{' '}
                      <span className="font-mono font-bold text-slate-800">A12-107-PCS</span>.
                    </p>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Baris header tidak wajib, tetapi dikenali otomatis. File hasil ekspor (kolom Koordinat Rak dan SKU) tetap terbaca.
                    </p>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <button
                      type="button"
                      onClick={handleDownloadImportTemplate}
                      disabled={isImporting}
                      className="min-h-[44px] flex items-center justify-center gap-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 px-4 py-2 rounded-lg font-bold text-xs transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <Download className="w-4 h-4" aria-hidden="true" />
                      Download Template Excel
                    </button>
                    <input
                      ref={importFileInputRef}
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      onChange={handleImportFileChange}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => importFileInputRef.current?.click()}
                      disabled={isImporting}
                      className="min-h-[44px] flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg font-bold text-xs transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
                      Pilih File Excel / CSV
                    </button>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Baris contoh di template hanya untuk menguji format. Hapus sebelum mengimpor data asli.
                  </p>
                </div>
              )}

              {importPanelMode === 'text' && (
                <div className="p-4 sm:p-5 space-y-3 border-b border-slate-200">
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2">
                    <p className="text-xs font-bold text-slate-900">Format Teks (1 baris = 1 data)</p>
                    <p className="text-xs text-slate-700 leading-relaxed">
                      Pemisah didukung: Tab (hasil salin dari Excel atau Google Sheets), titik koma, koma, atau garis tegak.
                      Susunannya <span className="font-mono">ID_CUSTOM;KODE_SKU;LOKASI_RAK</span>, sama seperti kolom Excel.
                    </p>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Saat disimpan, Lokasi Rak ditaruh di depan lalu diikuti ID Custom, jadi koordinatnya{' '}
                      <span className="font-mono font-bold text-slate-800">A12-107-PCS</span>.
                    </p>
                    <pre className="text-xs font-mono bg-white border border-slate-200 rounded-md p-2.5 overflow-x-auto text-slate-800 whitespace-pre">{IMPORT_TEXT_SAMPLE}</pre>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={handleCopyImportSample}
                        className="min-h-[40px] flex items-center justify-center gap-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 px-3 py-2 rounded-lg font-bold text-xs transition-colors"
                      >
                        <FileText className="w-4 h-4" aria-hidden="true" />
                        {importTextCopied ? 'Contoh Tersalin' : 'Salin Contoh'}
                      </button>
                      <input
                        ref={importTextFileInputRef}
                        type="file"
                        accept=".txt,text/plain"
                        onChange={handleImportTextFileChange}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => importTextFileInputRef.current?.click()}
                        disabled={isImporting}
                        className="min-h-[40px] flex items-center justify-center gap-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 px-3 py-2 rounded-lg font-bold text-xs transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <Upload className="w-4 h-4" aria-hidden="true" />
                        Upload .txt
                      </button>
                    </div>
                  </div>
                  <div>
                    <label htmlFor="import-text-area" className="block text-xs font-bold text-slate-900 mb-1">
                      Tempel data di sini
                    </label>
                    <textarea
                      id="import-text-area"
                      value={importTextValue}
                      onChange={e => setImportTextValue(e.target.value)}
                      rows={6}
                      spellCheck={false}
                      placeholder={'107-PCS;MATHSET-MS-421;A12\n108-BOX;BUKU-TULIS-SIDU-38;A13'}
                      className="w-full font-mono text-xs p-3 bg-white border border-slate-300 rounded-lg outline-none transition-colors focus:border-blue-600 focus:ring-1 focus:ring-blue-600"
                    />
                  </div>
                  <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setImportTextValue('');
                        if (importPreview?.fileName === 'Tempel Teks') setImportPreview(null);
                      }}
                      disabled={!importTextValue || isImporting}
                      className="min-h-[44px] px-4 py-2 border border-slate-300 text-slate-700 hover:bg-slate-100 rounded-lg font-bold text-xs transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      Bersihkan
                    </button>
                    <button
                      type="button"
                      onClick={handlePreviewTextImport}
                      disabled={isImporting || !importTextValue.trim()}
                      className="min-h-[44px] px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold text-xs transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      Pratinjau Data Teks
                    </button>
                  </div>
                </div>
              )}

              {isImporting && (
                <div
                  role="status"
                  aria-live="polite"
                  className="px-4 sm:px-5 py-3 bg-blue-50 border-b border-blue-200 flex items-center gap-2 text-xs font-semibold text-blue-900"
                >
                  <Clock className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{importProgress || 'Memproses...'}</span>
                </div>
              )}

              {importPreview && (
                <div className="p-4 sm:p-5 space-y-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-bold text-slate-900">{importPreview.fileName}</span>
                    <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold">
                      {importPreview.rows.length.toLocaleString('id-ID')} baris siap
                    </span>
                    {importPreview.skipped.length > 0 && (
                      <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-900 border border-amber-200 font-bold">
                        {importPreview.skipped.length.toLocaleString('id-ID')} baris dilewati
                      </span>
                    )}
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 font-bold">
                      Tujuan: {getStageLabel(importTarget)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Kolom Koordinat adalah gabungan Lokasi Rak di depan dan ID Custom di belakang. Baris yang koordinatnya atau SKU-nya
                    sudah terdaftar di Tahap 1-5 akan dilewati. Nama SKU disimpan dalam huruf besar.
                  </p>

                  <div className="overflow-x-auto border border-slate-200 rounded-lg">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200">
                        <tr className="font-bold text-slate-600 uppercase tracking-wider">
                          <th className="px-3 py-2">Baris</th>
                          <th className="px-3 py-2">ID Custom</th>
                          <th className="px-3 py-2">Kode SKU</th>
                          <th className="px-3 py-2">Lokasi Rak</th>
                          <th className="px-3 py-2">Koordinat</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {importPreview.rows.slice(0, IMPORT_PREVIEW_LIMIT).map(row => (
                          <tr key={`import-${row.line}`}>
                            <td className="px-3 py-2 font-mono text-slate-500">{row.line}</td>
                            <td className="px-3 py-2 font-mono text-slate-700">{row.id_custom || '-'}</td>
                            <td className="px-3 py-2 font-semibold text-slate-900">{row.sku}</td>
                            <td className="px-3 py-2 font-mono text-slate-700">{row.lokasi_rak || '-'}</td>
                            <td className="px-3 py-2 font-mono font-bold text-slate-800">{row.shelf_id}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {importPreview.rows.length > IMPORT_PREVIEW_LIMIT && (
                    <p className="text-xs text-slate-600 font-medium">
                      Menampilkan {IMPORT_PREVIEW_LIMIT} baris pertama dari {importPreview.rows.length.toLocaleString('id-ID')} baris.
                    </p>
                  )}

                  {importPreview.skipped.length > 0 && (
                    <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 space-y-1">
                      <p className="text-xs font-bold text-amber-900">Baris yang tidak akan diimport</p>
                      <ul className="text-xs text-amber-900 space-y-0.5 max-h-32 overflow-y-auto">
                        {importPreview.skipped.slice(0, 20).map(item => (
                          <li key={`skip-${item.line}`}>Baris {item.line}: {item.reason}</li>
                        ))}
                      </ul>
                      {importPreview.skipped.length > 20 && (
                        <p className="text-xs text-amber-900 font-medium">
                          dan {importPreview.skipped.length - 20} baris lainnya.
                        </p>
                      )}
                    </div>
                  )}

                  <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleCancelImport}
                      disabled={isImporting}
                      className="min-h-[44px] px-5 py-2.5 border border-slate-300 text-slate-700 hover:bg-slate-100 rounded-lg font-bold text-xs transition-colors disabled:opacity-50"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      onClick={handleRunImport}
                      disabled={isImporting || importPreview.rows.length === 0}
                      className="min-h-[44px] px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold text-xs flex items-center justify-center gap-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <Upload className="w-4 h-4" aria-hidden="true" />
                      {isImporting ? 'Mengimport...' : `Import ke ${getStageLabel(importTarget)}`}
                    </button>
                  </div>
                </div>
              )}

              {importResult && !importPreview && (
                <div className="p-4 sm:p-5">
                  <div className="flex items-start gap-3 bg-emerald-50 border border-emerald-200 rounded-lg p-3">
                    <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="text-xs text-emerald-900 space-y-0.5">
                      <p className="font-bold">
                        {importResult.inserted.toLocaleString('id-ID')} baris masuk ke {getStageLabel(importResult.table)}.
                      </p>
                      <p>
                        {importResult.skippedDuplicate.toLocaleString('id-ID')} dilewati karena rak atau SKU sudah terdaftar,
                        {' '}{importResult.skippedInvalid.toLocaleString('id-ID')} dilewati karena format tidak valid.
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="bg-white border flex flex-col border-slate-200 rounded-xl shadow-sm overflow-hidden">
              {/* Search & Date Filter Bar */}
              <div className="p-3.5 sm:p-4 border-b border-slate-200 bg-white space-y-3">
                <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
                  {/* Search Input */}
                  <div className="relative flex-1">
                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                    <input
                      type="text"
                      value={invSearch}
                      onChange={e => { setInvSearch(e.target.value); setInvPage(1); }}
                      placeholder="Cari Cepat: Koordinat Rak, SKU, atau Penginput..."
                      className="w-full min-h-[44px] pl-10 pr-10 py-2 bg-white border border-slate-300 rounded-lg text-sm font-medium focus:border-blue-600 focus:ring-1 focus:ring-blue-600 outline-none transition-colors"
                    />
                    {invSearch && (
                      <button
                        type="button"
                        onClick={() => { setInvSearch(''); setInvPage(1); }}
                        className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-400 hover:text-slate-600"
                        aria-label="Hapus pencarian"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  {/* Filter Tanggal (Tunggal & Rentang) */}
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-1.5 min-h-[44px] w-full sm:w-auto">
                      <Calendar className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                      <div className="flex flex-wrap items-center gap-1.5 text-xs flex-1">
                        <span className="text-slate-600 font-semibold">Tgl:</span>
                        <input
                          type="date"
                          aria-label="Tanggal mulai"
                          value={invStartDate}
                          onChange={(e) => { setInvStartDate(e.target.value); setInvPage(1); }}
                          className="bg-transparent text-slate-800 font-mono font-medium outline-none text-xs cursor-pointer min-h-[32px]"
                          title="Tanggal Mulai atau Tanggal Tunggal"
                        />
                        <span className="text-slate-500 font-bold">-</span>
                        <input
                          type="date"
                          aria-label="Tanggal akhir"
                          value={invEndDate}
                          onChange={(e) => { setInvEndDate(e.target.value); setInvPage(1); }}
                          className="bg-transparent text-slate-800 font-mono font-medium outline-none text-xs cursor-pointer min-h-[32px]"
                          title="Tanggal Akhir (Opsional untuk Rentang Tanggal)"
                        />
                      </div>
                      {(invStartDate || invEndDate) && (
                        <button
                          type="button"
                          aria-label="Reset filter tanggal"
                          onClick={() => { setInvStartDate(''); setInvEndDate(''); setInvPage(1); }}
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-500 hover:text-red-600 rounded-lg"
                          title="Reset filter tanggal"
                        >
                          <X className="w-4 h-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>

                    {/* Tombol Cepat Tanggal */}
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const today = formatLocalDate(new Date());
                          setInvStartDate(today);
                          setInvEndDate('');
                          setInvPage(1);
                        }}
                        className={`min-h-[44px] px-3 py-1 text-xs font-bold rounded-xl border transition-colors ${invStartDate === formatLocalDate(new Date()) && !invEndDate
                          ? 'bg-blue-50 text-blue-700 border-blue-300'
                          : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-300'
                          }`}
                      >
                        Hari Ini
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const d = new Date();
                          d.setDate(d.getDate() - 7);
                          setInvStartDate(formatLocalDate(d));
                          setInvEndDate(formatLocalDate(new Date()));
                          setInvPage(1);
                        }}
                        className="min-h-[44px] px-3 py-1 text-xs font-bold rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 transition-colors"
                      >
                        7 Hari
                      </button>
                    </div>
                  </div>
                </div>

                {/* Sub-bar Filter Status, Batal Select & Tombol Hapus devmodenew */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs text-slate-500 font-medium">
                      Data Terfilter: <strong className="font-mono text-slate-900">{filteredInv.length.toLocaleString('id-ID')}</strong> baris
                      {(invStartDate || invEndDate) && (
                        <span className="ml-1.5 px-2 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200 text-[11px] font-bold">
                          {invStartDate && !invEndDate ? `Tgl: ${invStartDate}` : `${invStartDate || '...'} s/d ${invEndDate || '...'}`}
                        </span>
                      )}
                    </span>

                    {selectedInv.size > 0 && (
                      <div className="flex items-center gap-1.5 ml-2">
                        <span className="font-bold text-xs text-blue-700 bg-blue-50 px-2.5 py-1 rounded-md border border-blue-200">
                          {selectedInv.size} Terpilih
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedInv(new Set());
                            addToast('Pilihan data dibatalkan', 'info');
                          }}
                          className="min-h-[36px] px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md text-xs font-bold border border-slate-300 transition-colors flex items-center gap-1"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Batal Select</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Tombol Hapus Data Terfilter / Terpilih (Langsung Muncul Tanpa devmodenew) */}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleDeleteFilteredInv}
                      disabled={isDeletingInv || filteredInv.length === 0}
                      className="min-h-[40px] flex items-center justify-center gap-1.5 bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white px-3.5 py-2 rounded-lg font-bold text-xs transition-colors shadow-sm disabled:opacity-40 disabled:cursor-not-allowed"
                      title="Hapus data berdasarkan filter dan seleksi saat ini"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>
                        {isDeletingInv
                          ? 'Menghapus...'
                          : selectedInv.size > 0
                            ? `Hapus Terpilih (${selectedInv.size.toLocaleString('id-ID')})`
                            : `Hapus Terfilter (${filteredInv.length.toLocaleString('id-ID')})`}
                      </span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto w-full">
                <table className="w-full min-w-[700px] text-left text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-600 uppercase tracking-wider">
                      <th className="px-4 py-3 w-12 text-center">
                        <input
                          type="checkbox"
                          className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                          checked={paginatedInv.length > 0 && paginatedInv.every(i => selectedInv.has(i.id))}
                          onChange={toggleSelectAllPageInv}
                          aria-label="Pilih semua di halaman ini"
                        />
                      </th>
                      <th className="px-4 py-3">Waktu Input</th>
                      <th className="px-4 py-3">Koordinat Rak</th>
                      <th className="px-4 py-3">SKU Terisi</th>
                      <th className="px-4 py-3">Penginput</th>
                      <th className="px-4 py-3 text-center">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {paginatedInv.map(i => {
                      const historyList = Array.isArray(i.editHistory) ? i.editHistory : [];
                      const lastEdit = historyList.length > 0 ? historyList[0] : null;

                      return (
                        <tr key={i.id} className={`transition-colors ${selectedInv.has(i.id) ? 'bg-blue-50/40' : 'hover:bg-slate-50/70'}`}>
                          <td className="px-4 py-3 text-center">
                            <input
                              type="checkbox"
                              className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                              checked={selectedInv.has(i.id)}
                              onChange={(e) => {
                                const newSet = new Set(selectedInv);
                                if (e.target.checked) newSet.add(i.id);
                                else newSet.delete(i.id);
                                setSelectedInv(newSet);
                              }}
                              aria-label={`Pilih baris ${i.shelfId}`}
                            />
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-slate-500 whitespace-nowrap">{new Date(i.timestamp).toLocaleString('id-ID')}</td>
                          <td className="px-4 py-3"><span className="font-mono font-bold text-xs text-slate-800 bg-slate-100 px-2.5 py-1 rounded border border-slate-200">{i.shelfId}</span></td>
                          <td className="px-4 py-3 font-semibold text-slate-900 break-words">{i.sku}</td>
                          <td className="px-4 py-3">
                            <div className="flex flex-col gap-0.5">
                              <span className="font-mono text-xs text-slate-700 font-medium truncate max-w-[200px]">{i.userEmail}</span>
                              {lastEdit && (
                                <span className="inline-flex items-center gap-1 text-[10px] text-emerald-700 font-mono" title={`Sebelumnya diinput oleh: ${lastEdit.previous_user}`}>
                                  <History className="w-3 h-3 shrink-0" />
                                  <span>Diedit: {lastEdit.edited_by}</span>
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-center">
                            <div className="flex items-center justify-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEditInvModal(i)}
                                className="min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors border border-transparent hover:border-blue-200"
                                title="Edit Koordinat Rak & SKU Terisi"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteSingleInv(i)}
                                className="min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors border border-transparent hover:border-rose-200"
                                title="Hapus Baris Ini"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {paginatedInv.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-6 py-10 text-center text-slate-500 text-xs font-medium">Tidak ada data terpetakan ditemukan.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination Inventory */}
              <div className="p-3.5 sm:p-4 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={toggleSelectAllTotalInv}
                    className="min-h-[36px] text-xs font-bold text-blue-600 hover:text-blue-800 hover:underline"
                  >
                    {filteredInv.every(i => selectedInv.has(i.id)) && filteredInv.length > 0 ? 'Batal Pilih Semua' : `Pilih Seluruh Filter Data (${filteredInv.length})`}
                  </button>
                  {selectedInv.size > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedInv(new Set());
                        addToast('Pilihan data dibatalkan', 'info');
                      }}
                      className="min-h-[36px] px-2.5 py-1 text-xs font-bold text-slate-700 hover:text-slate-900 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors"
                    >
                      Batal Select
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  <button type="button" disabled={invPage === 1} onClick={() => setInvPage(1)} className="min-h-[40px] min-w-[40px] flex items-center justify-center hover:bg-white rounded-lg disabled:opacity-30 border border-transparent hover:border-slate-300" aria-label="Halaman Pertama"><ChevronFirst className="w-4 h-4" /></button>
                  <button type="button" disabled={invPage === 1} onClick={() => setInvPage(p => p - 1)} className="min-h-[40px] min-w-[40px] flex items-center justify-center hover:bg-white rounded-lg disabled:opacity-30 border border-transparent hover:border-slate-300" aria-label="Halaman Sebelumnya"><ChevronLeft className="w-4 h-4" /></button>
                  <span className="px-3 text-xs font-bold text-slate-700">Hal {invPage} dari {totalInvPages || 1}</span>
                  <button type="button" disabled={invPage >= totalInvPages} onClick={() => setInvPage(p => p + 1)} className="min-h-[40px] min-w-[40px] flex items-center justify-center hover:bg-white rounded-lg disabled:opacity-30 border border-transparent hover:border-slate-300" aria-label="Halaman Selanjutnya"><ChevronRight className="w-4 h-4" /></button>
                  <button type="button" disabled={invPage >= totalInvPages} onClick={() => setInvPage(totalInvPages)} className="min-h-[40px] min-w-[40px] flex items-center justify-center hover:bg-white rounded-lg disabled:opacity-30 border border-transparent hover:border-slate-300" aria-label="Halaman Terakhir"><ChevronLast className="w-4 h-4" /></button>
                </div>
              </div>
            </div>

            {/* Modal Edit Pemetaan Inventaris */}
            {editingInvItem && (
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Edit Pemetaan Inventaris"
                className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-slate-900/55"
              >
                <div className="bg-white rounded-2xl max-w-lg w-full p-5 sm:p-6 shadow-xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                        <Edit3 className="w-4 h-4" aria-hidden="true" />
                      </div>
                      <div>
                        <h4 className="font-bold text-sm text-slate-900">Edit Pemetaan Inventaris</h4>
                        <span className="text-xs text-slate-600 font-medium">
                          Tahap Target: {exportTarget === 'inventory' ? 'Tahap 1' : exportTarget === 'inventory2' ? 'Tahap 2' : exportTarget === 'inventory3' ? 'Tahap 3' : exportTarget === 'inventory4' ? 'Tahap 4' : 'Tahap 5'}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label="Tutup modal edit inventaris"
                      onClick={() => setEditingInvItem(null)}
                      className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl"
                    >
                      <X className="w-5 h-5" aria-hidden="true" />
                    </button>
                  </div>

                  <form onSubmit={handleSaveInvEdit} className="space-y-3">
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block mb-1">1. Kolom ID</label>
                        <input
                          type="text"
                          required
                          value={editInvForm.idPart}
                          onChange={(e) => setEditInvForm(p => ({ ...p, idPart: e.target.value.toUpperCase() }))}
                          placeholder="A1, B2..."
                          className="w-full min-h-[44px] px-3 border border-slate-300 rounded-xl font-mono font-bold text-sm uppercase"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block mb-1">2. Rak</label>
                        <input
                          type="text"
                          required
                          value={editInvForm.rakPart}
                          onChange={(e) => setEditInvForm(p => ({ ...p, rakPart: e.target.value }))}
                          placeholder="01, 02..."
                          className="w-full min-h-[44px] px-3 border border-slate-300 rounded-xl font-mono font-bold text-sm"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block mb-1">3. Kemasan</label>
                        <input
                          type="text"
                          value={editInvForm.kemasanPart}
                          onChange={(e) => setEditInvForm(p => ({ ...p, kemasanPart: e.target.value.toUpperCase() }))}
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
                        value={editInvForm.sku}
                        onChange={(e) => setEditInvForm(p => ({ ...p, sku: e.target.value }))}
                        className="w-full min-h-[44px] px-3 border border-slate-300 rounded-xl font-bold text-sm"
                      />
                    </div>

                    <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-3 text-xs space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-1 text-blue-900 font-medium">
                        <span>Penginput Semula:</span>
                        <span className="font-mono font-bold break-all">{editingInvItem.userEmail}</span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-1 text-blue-900 font-medium">
                        <span>Penginput Pembaruan:</span>
                        <span className="font-mono font-bold text-blue-800 break-all">{user?.email || 'admin'} (Anda)</span>
                      </div>
                      <p className="text-[11px] text-blue-800 pt-1 border-t border-blue-200">
                        *Kolom penginput otomatis diperbarui ke email Anda dan jejak penginput sebelumnya tersimpan di riwayat revisi.
                      </p>
                    </div>

                    <div className="pt-2 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingInvItem(null)}
                        className="min-h-[44px] px-4 py-2 border border-slate-300 text-slate-700 rounded-xl font-bold text-xs hover:bg-slate-50"
                      >
                        Batal
                      </button>
                      <button
                        type="submit"
                        disabled={isSavingInvEdit}
                        className="min-h-[44px] px-5 py-2 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 disabled:opacity-50"
                      >
                        <Save className="w-4 h-4" aria-hidden="true" />
                        <span>{isSavingInvEdit ? 'Menyimpan...' : 'Simpan Perubahan'}</span>
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </section>
        )}

        {activeSubTab === 'master_all' && (
          <div className="space-y-4">
            <input
              type="file"
              ref={masterFileInputRef}
              accept=".xlsx,.xls,.csv"
              onChange={handleFileImportMasterAll}
              className="hidden"
            />

            {/* Progress Text if generating or deleting */}
            {isGenerating && genStatusText && (
              <div className="bg-blue-600 text-white p-4 rounded-xl flex items-center gap-3 shadow-sm">
                <Clock className="w-5 h-5 animate-spin shrink-0" aria-hidden="true" />
                <span className="font-bold text-sm">{genStatusText}</span>
              </div>
            )}

            <div className="bg-white p-4 sm:p-6 rounded-xl border border-slate-200 shadow-sm space-y-5">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2.5">
                    <Database className="w-5 h-5 text-blue-600 shrink-0" aria-hidden="true" />
                    Manajemen Master SKU All
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 mt-0.5">Kelola data master seluruh barang (Rak & ID + SKU)</p>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={handleClearAllMaster}
                    disabled={isGenerating}
                    className="min-h-[44px] bg-red-50 text-red-700 border border-red-200 px-3.5 py-2 rounded-xl font-bold text-xs flex items-center gap-1.5 hover:bg-red-100 transition-colors disabled:opacity-50"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                    Hapus Semua Data
                  </button>
                  <button
                    type="button"
                    onClick={() => masterFileInputRef.current?.click()}
                    disabled={isGenerating}
                    className="min-h-[44px] bg-emerald-50 text-emerald-800 border border-emerald-200 px-3.5 py-2 rounded-xl font-bold text-xs flex items-center gap-1.5 hover:bg-emerald-100 transition-colors disabled:opacity-50"
                  >
                    <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
                    Upload Excel
                  </button>
                  <button
                    type="button"
                    onClick={() => { setShowBulkMasterExcel(!showBulkMasterExcel); setShowBulkMasterText(false); }}
                    className={`min-h-[44px] px-3.5 py-2 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-colors ${showBulkMasterExcel ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                  >
                    <Upload className="w-4 h-4" aria-hidden="true" />
                    {showBulkMasterExcel ? 'Input Tunggal' : 'Import Excel (Paste)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setShowBulkMasterText(!showBulkMasterText); setShowBulkMasterExcel(false); }}
                    className={`min-h-[44px] px-3.5 py-2 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-colors ${showBulkMasterText ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                  >
                    <FileText className="w-4 h-4" aria-hidden="true" />
                    {showBulkMasterText ? 'Input Tunggal' : 'Import Text'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onRefresh()}
                    className="min-h-[44px] bg-slate-100 text-slate-700 px-3.5 py-2 rounded-xl font-bold text-xs flex items-center gap-1.5 hover:bg-slate-200 transition-colors"
                  >
                    Refresh
                  </button>
                </div>
              </div>

              {/* Paste Excel Mode */}
              {showBulkMasterExcel && (
                <div className="bg-blue-50/60 p-4 sm:p-5 rounded-xl border border-blue-200 space-y-3">
                  <h4 className="font-bold text-sm text-blue-950">Import Masal dari Excel (Paste)</h4>
                  <p className="text-xs text-blue-900 font-medium">
                    Salin & Tempel tabel Excel. Format: Kolom 1 = Rak & ID, Kolom 2 = Kode SKU.
                  </p>
                  <textarea
                    value={bulkMasterInput}
                    onChange={(e) => setBulkMasterInput(e.target.value)}
                    rows={8}
                    className="w-full p-3.5 rounded-xl border border-blue-200 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20 font-mono text-xs bg-white"
                    placeholder="A-01-01	SKU-100&#10;A-01-02	SKU-200"
                  />
                  <div className="flex flex-col-reverse sm:flex-row justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => { setBulkMasterInput(''); setShowBulkMasterExcel(false); }}
                      className="min-h-[44px] px-5 py-2 border border-slate-300 bg-white text-slate-700 rounded-xl font-bold text-xs hover:bg-slate-50"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      onClick={handleBulkMasterUpload}
                      disabled={isGenerating || !bulkMasterInput.trim()}
                      className="min-h-[44px] bg-blue-600 hover:bg-blue-700 text-white px-6 py-2 rounded-xl font-bold text-xs disabled:opacity-50"
                    >
                      {isGenerating ? 'Memproses...' : `Simpan (${bulkMasterInput.split('\n').filter(l => l.trim()).length} Data)`}
                    </button>
                  </div>
                </div>
              )}

              {/* Paste Text Mode */}
              {showBulkMasterText && (
                <div className="bg-blue-50/60 p-4 sm:p-5 rounded-xl border border-blue-200 space-y-3">
                  <h4 className="font-bold text-sm text-blue-950">Import Text (Format Bebas)</h4>
                  <p className="text-xs text-blue-900 font-medium">
                    Paste daftar per baris. Format: <code className="bg-white px-1.5 py-0.5 rounded border border-blue-200">[RAK_ID] [SPASI/KOMA/TAB] [KODE_SKU]</code>
                  </p>
                  <textarea
                    value={bulkMasterInput}
                    onChange={(e) => setBulkMasterInput(e.target.value)}
                    rows={8}
                    className="w-full p-3.5 rounded-xl border border-blue-200 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20 font-mono text-xs bg-white"
                    placeholder="A1-01 SKU-100&#10;A1-02 SKU-200"
                  />
                  <div className="flex flex-col-reverse sm:flex-row justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => { setBulkMasterInput(''); setShowBulkMasterText(false); }}
                      className="min-h-[44px] px-5 py-2 border border-slate-300 bg-white text-slate-700 rounded-xl font-bold text-xs hover:bg-slate-50"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      onClick={handleBulkMasterUpload}
                      disabled={isGenerating || !bulkMasterInput.trim()}
                      className="min-h-[44px] bg-blue-600 hover:bg-blue-700 text-white px-6 py-2 rounded-xl font-bold text-xs disabled:opacity-50"
                    >
                      {isGenerating ? 'Memproses...' : `Simpan (${bulkMasterInput.split('\n').filter(l => l.trim()).length} Data)`}
                    </button>
                  </div>
                </div>
              )}

              {/* Single Add / Edit Form */}
              {!showBulkMasterExcel && !showBulkMasterText && (
                <form onSubmit={handleSaveSingleMaster} className="bg-slate-50 p-4 sm:p-5 rounded-xl border border-slate-200 grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="md:col-span-2 flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-2">
                      <Plus className="w-4 h-4 text-blue-600" aria-hidden="true" />
                      {editingMasterItem ? 'Edit Data Master SKU All' : 'Tambah Master SKU All Baru'}
                    </span>
                    {editingMasterItem && (
                      <button
                        type="button"
                        onClick={() => { setEditingMasterItem(null); setMasterForm({ shelfId: '', sku: '' }); }}
                        className="min-h-[36px] px-2.5 text-xs font-bold text-slate-600 hover:text-slate-900"
                      >
                        Batal Edit
                      </button>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 block">Rak & ID (Shelf ID)</label>
                    <input
                      type="text"
                      value={masterForm.shelfId}
                      onChange={(e) => setMasterForm({ ...masterForm, shelfId: e.target.value.toUpperCase() })}
                      className="w-full min-h-[44px] px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20 outline-none font-bold uppercase text-sm transition-colors"
                      placeholder="CONTOH: A1-01"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 block">Kode SKU</label>
                    <input
                      type="text"
                      value={masterForm.sku}
                      onChange={(e) => setMasterForm({ ...masterForm, sku: e.target.value.toUpperCase() })}
                      className="w-full min-h-[44px] px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20 outline-none font-bold uppercase text-sm transition-colors"
                      placeholder="CONTOH: SKU-001"
                      required
                    />
                  </div>
                  <div className="md:col-span-2 flex justify-end">
                    <button type="submit" className="min-h-[44px] w-full sm:w-auto bg-blue-600 text-white font-bold px-6 py-2.5 rounded-xl flex items-center justify-center gap-2 text-xs hover:bg-blue-700 transition-colors">
                      <Plus className="w-4 h-4" aria-hidden="true" />
                      {editingMasterItem ? 'Simpan Perubahan' : 'Tambah ke Master All'}
                    </button>
                  </div>
                </form>
              )}

              {/* Search & Export Action Bar */}
              <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
                <div className="relative flex-1 w-full">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" aria-hidden="true" />
                  <input
                    type="text"
                    aria-label="Cari Master Data SKU All"
                    placeholder="Cari Master Data (Rak & ID atau SKU)..."
                    value={masterAllSearch}
                    onChange={(e) => { setMasterAllSearch(e.target.value); setMasterAllPage(1); }}
                    className="w-full min-h-[44px] pl-10 pr-10 py-2.5 bg-slate-50 border border-slate-300 rounded-xl outline-none focus:bg-white focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20 text-sm font-medium placeholder:text-slate-500 transition-colors"
                  />
                  {masterAllSearch && (
                    <button
                      type="button"
                      aria-label="Bersihkan pencarian Master All"
                      onClick={() => setMasterAllSearch('')}
                      className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center hover:bg-slate-200 rounded-lg text-slate-500 transition-colors"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2 flex-wrap w-full md:w-auto justify-between md:justify-end">
                  <span className="text-xs font-bold text-slate-600 mr-1">{filteredMasterAll.length} Items</span>

                  {/* Export Buttons - Always Available */}
                  {selectedMasterAll.size > 0 ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handleExportMasterAll(true)}
                        className="min-h-[44px] bg-blue-50 text-blue-700 px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border border-blue-200 hover:bg-blue-100 transition-colors"
                      >
                        <Download className="w-4 h-4" aria-hidden="true" />
                        Export Terpilih ({selectedMasterAll.size})
                      </button>
                      <button
                        type="button"
                        onClick={() => handleExportMasterAll(false)}
                        className="min-h-[44px] bg-slate-100 text-slate-700 px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 hover:bg-slate-200 transition-colors"
                      >
                        <Download className="w-4 h-4" aria-hidden="true" />
                        Export Semua ({filteredMasterAll.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSelectedMaster(Array.from(selectedMasterAll))}
                        className="min-h-[44px] bg-red-50 text-red-700 px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border border-red-200 hover:bg-red-100 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                        Hapus ({selectedMasterAll.size})
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleExportMasterAll(false)}
                      className="min-h-[44px] bg-blue-600 text-white px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 hover:bg-blue-700 transition-colors"
                    >
                      <Download className="w-4 h-4" aria-hidden="true" />
                      Export Excel ({filteredMasterAll.length})
                    </button>
                  )}
                </div>
              </div>

              {/* Mobile Cards View for Master All */}
              <div className="md:hidden space-y-2.5">
                {paginatedMasterAll.map((m, i) => {
                  const key = `${m.shelfId}__${m.sku}`;
                  const isChecked = selectedMasterAll.has(key);
                  return (
                    <div
                      key={i}
                      className={`p-3.5 rounded-xl border transition-colors ${isChecked ? 'bg-blue-50/50 border-blue-300' : 'bg-white border-slate-200'}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2 min-w-0 flex-1">
                          <label className="min-w-[44px] min-h-[44px] -ml-2 -mt-2 flex items-center justify-center shrink-0 cursor-pointer">
                            <input
                              type="checkbox"
                              aria-label={`Pilih ${m.shelfId} ${m.sku}`}
                              className="w-5 h-5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                              checked={isChecked}
                              onChange={(e) => {
                                const newSet = new Set(selectedMasterAll);
                                if (e.target.checked) newSet.add(key);
                                else newSet.delete(key);
                                setSelectedMasterAll(newSet);
                              }}
                            />
                          </label>
                          <div className="min-w-0 flex-1">
                            <span className="inline-block font-mono bg-blue-50 text-blue-800 font-bold text-xs px-2.5 py-0.5 rounded-md border border-blue-200 mb-1">
                              {m.shelfId}
                            </span>
                            <p className="text-sm font-bold text-slate-900 break-words">{m.sku}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingMasterItem({ id: m.id, shelfId: m.shelfId, sku: m.sku, oldShelfId: m.shelfId, oldSku: m.sku });
                              setMasterForm({ shelfId: m.shelfId, sku: m.sku });
                            }}
                            aria-label={`Edit master ${m.shelfId}`}
                            className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded-lg"
                          >
                            <Edit3 className="w-4 h-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSingleMaster(m)}
                            aria-label={`Hapus master ${m.shelfId}`}
                            className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-600 hover:text-rose-700 hover:bg-rose-50 rounded-lg"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
                {filteredMasterAll.length === 0 && (
                  <div className="p-8 text-center text-slate-600 font-medium text-xs border border-dashed border-slate-300 rounded-xl">
                    {masterAllSearch ? `Tidak ada data Master All yang cocok dengan "${masterAllSearch}".` : 'Belum ada data Master All. Tambahkan data di formulir atau import dari Excel.'}
                  </div>
                )}
              </div>

              {/* Desktop Master All Table */}
              <div className="hidden md:block bg-white rounded-xl border border-slate-200 overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3.5 w-12">
                        <input
                          type="checkbox"
                          aria-label="Pilih semua data Master All di halaman ini"
                          className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                          checked={paginatedMasterAll.length > 0 && paginatedMasterAll.every(m => selectedMasterAll.has(`${m.shelfId}__${m.sku}`))}
                          onChange={(e) => toggleSelectAllPageMaster(e.target.checked)}
                        />
                      </th>
                      <th className="px-4 py-3.5 text-xs font-bold uppercase text-slate-600 tracking-wider">Rak & ID</th>
                      <th className="px-4 py-3.5 text-xs font-bold uppercase text-slate-600 tracking-wider">Kode SKU</th>
                      <th className="px-4 py-3.5 text-xs font-bold uppercase text-slate-600 tracking-wider text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {paginatedMasterAll.map((m, i) => {
                      const key = `${m.shelfId}__${m.sku}`;
                      return (
                        <tr key={i} className={`transition-colors ${selectedMasterAll.has(key) ? 'bg-blue-50/40' : 'hover:bg-slate-50'}`}>
                          <td className="px-4 py-3">
                            <input
                              type="checkbox"
                              aria-label={`Pilih ${m.shelfId} ${m.sku}`}
                              className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                              checked={selectedMasterAll.has(key)}
                              onChange={(e) => {
                                const newSet = new Set(selectedMasterAll);
                                if (e.target.checked) newSet.add(key);
                                else newSet.delete(key);
                                setSelectedMasterAll(newSet);
                              }}
                            />
                          </td>
                          <td className="px-4 py-3">
                            <span className="font-mono bg-blue-50 text-blue-800 font-bold text-xs px-2.5 py-1 rounded-md border border-blue-200 whitespace-nowrap">
                              {m.shelfId}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-sm font-bold text-slate-800 break-words">{m.sku}</td>
                          <td className="px-4 py-3 text-right">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingMasterItem({ id: m.id, shelfId: m.shelfId, sku: m.sku, oldShelfId: m.shelfId, oldSku: m.sku });
                                  setMasterForm({ shelfId: m.shelfId, sku: m.sku });
                                }}
                                className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded-lg transition-colors"
                                title="Edit Master Row"
                                aria-label={`Edit master ${m.shelfId}`}
                              >
                                <Edit3 className="w-4 h-4" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteSingleMaster(m)}
                                className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-600 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors"
                                title="Hapus Master Row"
                                aria-label={`Hapus master ${m.shelfId}`}
                              >
                                <Trash2 className="w-4 h-4" aria-hidden="true" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {filteredMasterAll.length === 0 && (
                  <div className="p-10 text-center text-slate-600 font-medium text-xs">
                    {masterAllSearch ? `Tidak ada data Master All yang cocok dengan "${masterAllSearch}".` : 'Belum ada data Master All. Tambahkan data di formulir atau import dari Excel.'}
                  </div>
                )}
              </div>

              {/* Pagination & Select All Footer */}
              <div className="p-3.5 sm:p-4 bg-slate-50 border-t border-slate-200 rounded-xl flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={toggleSelectAllTotalMaster}
                    className="min-h-[40px] text-xs font-bold text-blue-700 hover:text-blue-800 hover:underline"
                  >
                    {filteredMasterAll.length > 0 && filteredMasterAll.every(m => selectedMasterAll.has(`${m.shelfId}__${m.sku}`)) ? 'Batal Pilih Semua' : 'Pilih Semua Data Master'}
                  </button>
                </div>
                <div className="flex items-center gap-1">
                  <button type="button" disabled={masterAllPage === 1} onClick={() => setMasterAllPage(1)} aria-label="Halaman pertama" className="min-w-[44px] min-h-[44px] flex items-center justify-center hover:bg-white rounded-lg disabled:opacity-30"><ChevronFirst className="w-4 h-4" aria-hidden="true" /></button>
                  <button type="button" disabled={masterAllPage === 1} onClick={() => setMasterAllPage(p => p - 1)} aria-label="Halaman sebelumnya" className="min-w-[44px] min-h-[44px] flex items-center justify-center hover:bg-white rounded-lg disabled:opacity-30"><ChevronLeft className="w-4 h-4" aria-hidden="true" /></button>
                  <span className="px-3 text-xs font-bold text-slate-700">Hal {masterAllPage} dari {totalMasterAllPages || 1}</span>
                  <button type="button" disabled={masterAllPage >= totalMasterAllPages} onClick={() => setMasterAllPage(p => p + 1)} aria-label="Halaman selanjutnya" className="min-w-[44px] min-h-[44px] flex items-center justify-center hover:bg-white rounded-lg disabled:opacity-30"><ChevronRight className="w-4 h-4" aria-hidden="true" /></button>
                  <button type="button" disabled={masterAllPage >= totalMasterAllPages} onClick={() => setMasterAllPage(totalMasterAllPages)} aria-label="Halaman terakhir" className="min-w-[44px] min-h-[44px] flex items-center justify-center hover:bg-white rounded-lg disabled:opacity-30"><ChevronLast className="w-4 h-4" aria-hidden="true" /></button>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeSubTab === 'stages' && (
          <section className="space-y-4">
            <div className="bg-white p-4 sm:p-6 rounded-xl border border-slate-200 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-11 h-11 bg-blue-600 text-white rounded-xl flex items-center justify-center shrink-0">
                    <Target className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">Tahap Tujuan Pemetaan Aktif</span>
                    <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">{getStageLabel(selectedMappingStage)}</h2>
                    <p className="text-xs sm:text-sm text-slate-600 mt-1">
                      Semua scan masuk dari Stasiun Pemetaan disimpan ke {getStageLabel(selectedMappingStage)}.
                    </p>
                  </div>
                </div>
                <div className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold shrink-0 self-start ${realtimeStatus === 'live'
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : realtimeStatus === 'connecting'
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-red-50 text-red-800 border-red-200'
                  }`}>
                  <span
                    className={`w-2 h-2 rounded-full ${realtimeStatus === 'live' ? 'bg-emerald-600' : realtimeStatus === 'connecting' ? 'bg-amber-500' : 'bg-red-600'
                      }`}
                    aria-hidden="true"
                  />
                  {realtimeStatus === 'live' ? 'Sinkron real-time' : realtimeStatus === 'connecting' ? 'Menyambung' : 'Terputus'}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <span className="text-slate-500 block font-medium">Diubah oleh</span>
                  <span className="font-semibold text-slate-900 block truncate">{stageMeta.updatedBy || 'Belum tercatat'}</span>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <span className="text-slate-500 block font-medium">Waktu perubahan</span>
                  <span className="font-semibold text-slate-900 block">{formatStageMoment(stageMeta.updatedAt)}</span>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <span className="text-slate-500 block font-medium">Data di tahap ini</span>
                  <span className="font-mono font-bold text-slate-900 tabular-nums block">
                    {stageCounts[selectedMappingStage].toLocaleString('id-ID')} baris
                  </span>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  onClick={() => {
                    loadStageMeta();
                    loadStageHistory();
                    onRefresh();
                    addToast('Sinkronisasi tahap diminta', 'info');
                  }}
                  className="min-h-[44px] flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 rounded-xl font-bold text-xs transition-colors"
                >
                  <History className="w-4 h-4" aria-hidden="true" />
                  Sinkronkan Sekarang
                </button>
                <button
                  type="button"
                  disabled={isLastStage || isSavingMappingStage}
                  onClick={() => handleChangeActiveMappingStage(nextStageKey)}
                  className="min-h-[44px] flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-xl font-bold text-xs transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                  {isLastStage ? 'Sudah di tahap terakhir' : `Naik ke ${getStageLabel(nextStageKey)}`}
                </button>
              </div>
            </div>
            <div className="bg-white p-4 sm:p-6 rounded-xl border border-slate-200 shadow-sm space-y-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Pilih Tahap Tujuan</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Perubahan berlaku untuk semua operator yang sedang membuka aplikasi, tanpa perlu muat ulang halaman.
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                {MAPPING_STAGE_OPTIONS.map((stageKey) => {
                  const isActive = selectedMappingStage === stageKey;
                  return (
                    <button
                      key={stageKey}
                      type="button"
                      disabled={isSavingMappingStage}
                      onClick={() => handleChangeActiveMappingStage(stageKey)}
                      aria-pressed={isActive}
                      className={`min-h-[68px] p-3 rounded-xl border text-left transition-colors flex flex-col justify-between gap-1.5 cursor-pointer disabled:opacity-60 ${isActive
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-slate-50 hover:bg-slate-100 text-slate-800 border-slate-200'
                        }`}
                    >
                      <div className="flex items-center justify-between gap-1 w-full">
                        <span className="text-xs font-bold">{getStageLabel(stageKey)}</span>
                        {isActive && (
                          <span className="text-[10px] font-mono font-semibold bg-white/20 text-white px-1.5 py-0.5 rounded">
                            Aktif
                          </span>
                        )}
                      </div>
                      <span className={`font-mono text-xs tabular-nums ${isActive ? 'text-blue-100' : 'text-slate-500'}`}>
                        {stageCounts[stageKey].toLocaleString('id-ID')} data
                      </span>
                    </button>
                  );
                })}
              </div>

              {isSavingMappingStage && (
                <p className="text-xs text-blue-700 font-semibold">Menyimpan tahap aktif...</p>
              )}
            </div>




            <div className="bg-white p-4 sm:p-6 rounded-xl border border-slate-200 shadow-sm space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <History className="w-4 h-4 text-slate-500" aria-hidden="true" />
                  <h3 className="text-sm font-bold text-slate-900">Riwayat Perubahan Tahap</h3>
                </div>
                <button
                  type="button"
                  onClick={loadStageHistory}
                  disabled={isStageHistoryLoading}
                  className="min-h-[44px] px-3 py-2 rounded-lg border border-slate-200 text-slate-700 font-bold text-xs hover:bg-slate-50 disabled:opacity-50"
                >
                  {isStageHistoryLoading ? 'Memuat...' : 'Muat Ulang'}
                </button>
              </div>

              {stageHistory.length === 0 ? (
                <p className="text-xs text-slate-500 py-3">Belum ada perubahan tahap yang tercatat.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {stageHistory.map((entry) => (
                    <div key={entry.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                      <div className="min-w-0">
                        <span className="text-xs font-semibold text-slate-900 block">
                          {getStageLabel(entry.old_data?.stage || 'inventory')} ke {getStageLabel(entry.new_data?.stage || 'inventory')}
                        </span>
                        <span className="text-[11px] text-slate-500 block truncate">{entry.user_email || 'unknown'}</span>
                      </div>
                      <span className="text-[11px] font-mono text-slate-500 tabular-nums shrink-0">
                        {formatStageMoment(entry.created_at)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {activeSubTab === 'settings' && (
          <div className="space-y-4">
            <div className="bg-white p-5 sm:p-6 rounded-xl border border-slate-200 shadow-sm max-w-2xl mx-auto space-y-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 bg-blue-50 border border-blue-200 rounded-xl flex items-center justify-center text-blue-700 shrink-0">
                  <Target className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-bold text-slate-900">Tahap Tujuan Pemetaan Aktif</h3>
                  <p className="text-xs text-slate-500 leading-relaxed mt-0.5">
                    Input baru dari Stasiun Pemetaan disimpan ke {getStageLabel(selectedMappingStage)}. Perubahan tahap
                    dilakukan di menu Tahap agar tersimpan di riwayat.
                  </p>
                </div>
              </div>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <span className="font-mono text-xs font-bold px-3 py-2 rounded-lg bg-blue-50 text-blue-800 border border-blue-200 text-center sm:text-left">
                  {getStageLabel(selectedMappingStage)} • {stageCounts[selectedMappingStage].toLocaleString('id-ID')} data
                </span>
                <button
                  type="button"
                  onClick={() => setActiveSubTab('stages')}
                  className="min-h-[44px] px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-2"
                >
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                  Buka Menu Tahap
                </button>
              </div>
            </div>

            <div className="bg-white p-5 sm:p-6 rounded-xl border border-slate-200 shadow-sm max-w-2xl mx-auto space-y-4">
              <div className="flex items-start gap-3">
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${mappingMode === 'auto'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  : 'bg-slate-100 border-slate-200 text-slate-700'
                  }`}>
                  <Target className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-bold text-slate-900">Mode Pemetaan (ID &amp; Rak)</h3>
                  <p className="text-xs text-slate-500 leading-relaxed mt-0.5">
                    Manual: staf memilih ID dan Rak sendiri seperti biasa. Otomatis: ID &amp; Rak bergulir sendiri
                    ({autoPreview.first} sampai {autoPreview.last}), sedangkan Kemasan dan SKU tetap dipilih manual
                    oleh staf.
                  </p>
                </div>
                <span className={`text-[11px] font-bold px-2 py-1 rounded-md border shrink-0 ${isLoadingMappingMode
                  ? 'bg-slate-50 text-slate-600 border-slate-200'
                  : mappingMode === 'auto'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-slate-100 text-slate-700 border-slate-200'
                  }`}>
                  {isLoadingMappingMode ? 'Memuat...' : mappingMode === 'auto' ? 'Otomatis' : 'Manual'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={isSavingMappingMode}
                  onClick={() => saveMappingMode('manual')}
                  aria-pressed={mappingMode === 'manual'}
                  className={`min-h-[64px] p-3 rounded-xl border text-left transition-colors disabled:opacity-60 ${mappingMode === 'manual'
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50 hover:bg-slate-100 text-slate-800 border-slate-200'
                    }`}
                >
                  <span className="text-xs font-bold block">Manual</span>
                  <span className={`text-[11px] block mt-0.5 ${mappingMode === 'manual' ? 'text-slate-300' : 'text-slate-500'}`}>
                    Staf pilih ID &amp; Rak sendiri
                  </span>
                </button>
                <button
                  type="button"
                  disabled={isSavingMappingMode}
                  onClick={() => saveMappingMode('auto')}
                  aria-pressed={mappingMode === 'auto'}
                  className={`min-h-[64px] p-3 rounded-xl border text-left transition-colors disabled:opacity-60 ${mappingMode === 'auto'
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-slate-50 hover:bg-slate-100 text-slate-800 border-slate-200'
                    }`}
                >
                  <span className="text-xs font-bold block">Otomatis</span>
                  <span className={`text-[11px] block mt-0.5 ${mappingMode === 'auto' ? 'text-emerald-100' : 'text-slate-500'}`}>
                    ID &amp; Rak bergulir otomatis
                  </span>
                </button>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 sm:p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700">Konfigurasi Penomoran Otomatis</span>
                  <span className="text-[11px] font-mono font-bold text-slate-600 tabular-nums shrink-0">{autoPreview.total} slot</span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <label className="space-y-1">
                    <span className="text-[10px] font-bold uppercase tracking-wide text-slate-600 block">Prefix (ID)</span>
                    <input
                      type="text"
                      value={autoForm.prefix}
                      onChange={(e) => setAutoForm(f => ({ ...f, prefix: e.target.value.toUpperCase() }))}
                      className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 bg-white font-mono font-bold text-sm text-slate-900 outline-none focus:border-blue-500"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] font-bold uppercase tracking-wide text-slate-600 block">Mulai dari</span>
                    {/* Boleh dikosongkan: kosong = mulai dari 1 */}
                    <input
                      type="text"
                      inputMode="numeric"
                      value={autoForm.start}
                      placeholder="1"
                      onChange={(e) => setAutoForm(f => ({ ...f, start: e.target.value.replace(/[^\d]/g, '').slice(0, 5) }))}
                      className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 bg-white font-mono font-bold text-sm text-slate-900 outline-none focus:border-blue-500 tabular-nums"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] font-bold uppercase tracking-wide text-slate-600 block">Maks rak</span>
                    {/* Boleh dikosongkan: kosong = pakai default 3000 */}
                    <input
                      type="text"
                      inputMode="numeric"
                      value={autoForm.max}
                      placeholder="3000"
                      onChange={(e) => setAutoForm(f => ({ ...f, max: e.target.value.replace(/[^\d]/g, '').slice(0, 5) }))}
                      className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 bg-white font-mono font-bold text-sm text-slate-900 outline-none focus:border-blue-500 tabular-nums"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] font-bold uppercase tracking-wide text-slate-600 block">Digit angka</span>
                    <input
                      type="number"
                      min={1}
                      max={4}
                      value={autoForm.pad}
                      onChange={(e) => {
                        const next = Number(e.target.value);
                        setAutoForm(f => ({ ...f, pad: Number.isFinite(next) ? Math.min(4, Math.max(1, Math.round(next))) : 2 }));
                      }}
                      className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 bg-white font-mono font-bold text-sm text-slate-900 outline-none focus:border-blue-500 tabular-nums"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wide text-slate-600">Maks cepat:</span>
                  {[500, 1000, 3000].map((limit) => (
                    <button
                      key={limit}
                      type="button"
                      onClick={() => setAutoForm(f => ({ ...f, max: String(limit) }))}
                      aria-pressed={autoForm.max === String(limit)}
                      className={`min-h-[36px] px-3 rounded-lg border font-mono font-bold text-xs tabular-nums transition-colors ${autoForm.max === String(limit)
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                        }`}
                    >
                      {limit}
                    </button>
                  ))}
                </div>

                <label className="space-y-1 block">
                  <span className="text-[10px] font-bold uppercase tracking-wide text-slate-600 block">Prefix yang bisa dipilih staf (pisahkan dengan koma)</span>
                  <input
                    type="text"
                    value={autoForm.prefixes}
                    onChange={(e) => setAutoForm(f => ({ ...f, prefixes: e.target.value }))}
                    placeholder="A1, A2, A3, A4, A5"
                    className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 bg-white font-mono font-semibold text-sm text-slate-900 outline-none focus:border-blue-500"
                  />
                </label>

                <p className="text-[11px] text-slate-700 bg-white border border-slate-200 rounded-lg px-3 py-2 leading-relaxed">
                  Rak bergulir <span className="font-mono font-bold">{autoPreview.first}</span> sampai{' '}
                  <span className="font-mono font-bold">{autoPreview.last}</span> ({autoPreview.total} rak). Kemasan dan SKU
                  tetap diisi manual.
                </p>

                {autoPreview.overLimit && (
                  <p
                    role="status"
                    className="text-[11px] bg-amber-50 border border-amber-200 text-amber-900 rounded-lg px-3 py-2 leading-relaxed"
                  >
                    Prefix <span className="font-mono font-bold">{autoPreview.prefix}</span> sudah memakai rak sampai{' '}
                    <span className="font-mono font-bold">{autoPreview.highestUsed}</span> di tahap aktif. Maks rak tetap
                    dipakai sebagai titik mulai bergulir, dan stasiun pemetaan lanjut dari{' '}
                    <span className="font-mono font-bold">{autoPreview.effectiveLast}</span> supaya tidak macet.
                  </p>
                )}

                <button
                  type="button"
                  disabled={isSavingMappingMode}
                  onClick={() => saveMappingMode(mappingMode)}
                  className="min-h-[48px] w-full px-4 py-2.5 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-xl font-bold text-xs transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <Save className="w-4 h-4" aria-hidden="true" />
                  {isSavingMappingMode ? 'Menyimpan...' : 'Simpan Konfigurasi Otomatis'}
                </button>
              </div>
            </div>

            <div className="bg-white p-6 sm:p-8 rounded-xl border border-slate-200 shadow-sm text-center max-w-2xl mx-auto">
              <div className="w-14 h-14 bg-blue-50 border border-blue-200 rounded-xl flex items-center justify-center text-blue-700 mx-auto mb-4">
                <Layers className="w-7 h-7" />
              </div>
              <h3 className="text-lg font-bold text-slate-900 mb-1.5">Pengaturan Dasbor</h3>
              <p className="text-slate-500 text-xs sm:text-sm mb-6 leading-relaxed px-4">Kontrol visibilitas Tahap 1 sampai 5 di Dasbor secara global untuk semua user aktif.</p>

              <div className="space-y-2.5">
                {Object.entries(stageSettings).map(([key, isVisible]) => {
                  const isAllMaster = key === 'all_master';
                  const isVerif = key === 'verifications';
                  const label = isAllMaster ? 'Semua Data' : isVerif ? 'Verifikasi Staff' : `Tahap ${key.replace('inventory', '') || '1'}`;
                  const icon = isAllMaster ? 'SD' : isVerif ? 'VS' : (key.replace('inventory', '') || '1');
                  return (
                    <div key={key} className="flex items-center justify-between p-3.5 sm:p-4 bg-slate-50 rounded-lg border border-slate-200 hover:border-slate-300 transition-colors">
                      <div className="flex items-center gap-3">
                        <div className={`w-8 h-8 rounded-md flex items-center justify-center font-bold text-xs ${isVisible ? (isVerif ? 'bg-emerald-700 text-white' : 'bg-blue-600 text-white') : 'bg-slate-200 text-slate-500'}`}>
                          {icon}
                        </div>
                        <span className="font-semibold text-xs sm:text-sm text-slate-800 tracking-tight">Tampilkan {label}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleToggleStage(key, isVisible)}
                        className={`w-12 h-7 rounded-full transition-colors relative min-h-[44px] flex items-center`}
                        aria-label={`Toggle ${label}`}
                      >
                        <div className={`w-12 h-6 rounded-full transition-colors relative ${isVisible ? (isVerif ? 'bg-emerald-600' : 'bg-blue-600') : 'bg-slate-300'}`}>
                          <div className={`absolute top-0.5 w-5 h-5 bg-white rounded-full transition-all shadow-sm ${isVisible ? 'left-6' : 'left-0.5'}`} />
                        </div>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {activeSubTab === 'logs' && (
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-4 bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-sm">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 bg-slate-900 text-white rounded-xl flex items-center justify-center shrink-0">
                  <Clock className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight truncate">Riwayat Aktivitas</h2>
                  <p className="text-xs sm:text-sm text-slate-600">Log perubahan master data (Real-time)</p>
                </div>
              </div>
              <button
                type="button"
                onClick={fetchLogs}
                aria-label="Muat ulang riwayat aktivitas"
                title="Muat Ulang Log"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center hover:bg-slate-100 rounded-xl border border-slate-200 text-slate-600 hover:text-slate-900 transition-colors shrink-0"
              >
                <Upload className="w-4 h-4 rotate-180" aria-hidden="true" />
              </button>
            </div>

            <div className="bg-white border flex flex-col border-slate-200 rounded-xl shadow-sm overflow-hidden">
              <div className="p-3.5 sm:p-4 border-b border-slate-200 bg-white">
                <div className="relative w-full">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" aria-hidden="true" />
                  <input
                    type="text"
                    aria-label="Cari Riwayat Aktivitas"
                    value={logSearch}
                    onChange={e => setLogSearch(e.target.value)}
                    placeholder="Cari Riwayat: Email, Tabel, atau Kode..."
                    className="w-full min-h-[44px] pl-10 pr-10 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-medium focus:bg-white focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20 outline-none transition-colors"
                  />
                  {logSearch && (
                    <button
                      type="button"
                      aria-label="Bersihkan pencarian log"
                      onClick={() => setLogSearch('')}
                      className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center hover:bg-slate-200 rounded-lg text-slate-500 transition-colors"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px]">
                  <thead className="bg-slate-50 text-left border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3 text-xs font-bold text-slate-600 uppercase tracking-wider">Waktu</th>
                      <th className="px-4 py-3 text-xs font-bold text-slate-600 uppercase tracking-wider">User</th>
                      <th className="px-4 py-3 text-xs font-bold text-slate-600 uppercase tracking-wider">Aksi</th>
                      <th className="px-4 py-3 text-xs font-bold text-slate-600 uppercase tracking-wider">Tabel</th>
                      <th className="px-4 py-3 text-xs font-bold text-slate-600 uppercase tracking-wider">Record</th>
                      <th className="px-4 py-3 text-xs font-bold text-slate-600 uppercase tracking-wider">Detail</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {filteredLogs.map(l => (
                      <tr key={l.id} className="hover:bg-slate-50 transition-colors">
                        <td className="px-4 py-3 whitespace-nowrap text-xs font-mono text-slate-600">{new Date(l.created_at).toLocaleString('id-ID')}</td>
                        <td className="px-4 py-3 font-semibold text-xs text-slate-800">{l.user_email}</td>
                        <td className="px-4 py-3">
                          <span className={`px-2 py-0.5 rounded-md text-[11px] font-bold uppercase tracking-wider border ${l.action_type === 'DELETE' ? 'bg-red-50 text-red-700 border-red-200' :
                            l.action_type === 'UPDATE' ? 'bg-amber-50 text-amber-800 border-amber-200' : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            }`}>
                            {l.action_type}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-600">{l.table_name}</td>
                        <td className="px-4 py-3 font-mono font-bold text-xs text-slate-900">{l.record_id}</td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => setSelectedLogDetail(l)}
                            className="min-h-[36px] px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 font-bold text-xs inline-flex items-center gap-1.5 transition-colors"
                          >
                            <Info className="w-3.5 h-3.5" aria-hidden="true" />
                            Lihat JSON
                          </button>
                        </td>
                      </tr>
                    ))}
                    {filteredLogs.length === 0 && !isLogsLoading && (
                      <tr><td colSpan={6} className="px-4 py-10 text-center text-slate-600 text-xs font-medium">
                        {logSearch ? `Tidak ada log aktivitas yang cocok dengan "${logSearch}".` : 'Belum ada riwayat aktivitas tercatat.'}
                      </td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {selectedLogDetail && (
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Detail JSON Log Aktivitas"
                className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-slate-900/60"
              >
                <div className="bg-white rounded-2xl max-w-2xl w-full p-5 sm:p-6 shadow-xl border border-slate-200 space-y-4 max-h-[88vh] flex flex-col">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3 shrink-0 gap-2">
                    <div className="min-w-0">
                      <h4 className="font-bold text-sm text-slate-900">Detail Perubahan Data</h4>
                      <p className="text-xs text-slate-600 font-mono truncate">
                        {selectedLogDetail.action_type} • {selectedLogDetail.table_name} • {selectedLogDetail.record_id}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label="Tutup detail log"
                      onClick={() => setSelectedLogDetail(null)}
                      className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl shrink-0"
                    >
                      <X className="w-5 h-5" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="overflow-y-auto flex-1 space-y-3 text-xs">
                    <div>
                      <span className="text-xs font-bold text-slate-700 block mb-1">Data Sebelumnya (old_data)</span>
                      <pre className="p-3 bg-slate-900 text-slate-100 rounded-xl overflow-x-auto font-mono text-xs">
                        {selectedLogDetail.old_data ? JSON.stringify(selectedLogDetail.old_data, null, 2) : 'null'}
                      </pre>
                    </div>
                    <div>
                      <span className="text-xs font-bold text-slate-700 block mb-1">Data Baru (new_data)</span>
                      <pre className="p-3 bg-slate-900 text-emerald-300 rounded-xl overflow-x-auto font-mono text-xs">
                        {selectedLogDetail.new_data ? JSON.stringify(selectedLogDetail.new_data, null, 2) : 'null'}
                      </pre>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex justify-end shrink-0">
                    <button
                      type="button"
                      onClick={() => setSelectedLogDetail(null)}
                      className="min-h-[44px] px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-bold text-xs"
                    >
                      Tutup
                    </button>
                  </div>
                </div>
              </div>
            )}
          </section>
        )}

        {activeSubTab === 'sql' && (
          <section className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-900 border border-slate-800 p-4 sm:p-5 rounded-xl shadow-sm text-white">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-blue-600 text-white rounded-xl flex items-center justify-center shrink-0">
                  <Terminal className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-base sm:text-lg font-bold tracking-tight">SQL Editor</h2>
                  <p className="text-xs text-slate-300">Jalankan perintah database langsung (Mode Admin)</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold text-slate-300 uppercase tracking-wider px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800">
                  Ctrl + Enter untuk jalan
                </span>
                <button
                  type="button"
                  onClick={() => setShowSqlHistory(prev => !prev)}
                  aria-expanded={showSqlHistory}
                  className="min-h-[44px] px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold flex items-center gap-2"
                >
                  <History className="w-4 h-4" aria-hidden="true" />
                  Riwayat ({sqlHistory.length})
                </button>
              </div>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-xl shadow-sm overflow-hidden flex flex-col min-h-[420px]">
              <div className="flex-1 p-4 sm:p-6 flex flex-col gap-4">
                <div className="flex-1 min-h-[200px] relative rounded-xl overflow-hidden border border-slate-700 focus-within:border-blue-500 transition-colors">
                  <textarea
                    ref={sqlEditorRef}
                    aria-label="Editor Query SQL"
                    value={sqlQuery}
                    onChange={e => setSqlQuery(e.target.value)}
                    onKeyDown={e => {
                      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                        e.preventDefault();
                        runFromEditor();
                      }
                    }}
                    placeholder="-- Contoh: SELECT * FROM activity_logs LIMIT 10;&#10;-- Blok sebagian teks lalu Ctrl + Enter untuk menjalankan hanya bagian itu"
                    className="w-full h-full min-h-[200px] bg-slate-950 p-4 sm:p-5 text-emerald-300 font-mono text-sm resize-y outline-none placeholder:text-slate-500"
                  />
                  <div className="hidden sm:block absolute top-3 right-3 text-[11px] font-bold text-slate-300 uppercase tracking-wider bg-slate-900 px-3 py-1 rounded-md border border-slate-700 pointer-events-none">
                    PostgreSQL Engine
                  </div>
                  <div className="hidden sm:block absolute bottom-3 right-3 text-[11px] font-mono text-slate-500 bg-slate-900 px-2 py-1 rounded-md border border-slate-800 pointer-events-none">
                    {sqlQuery.length} karakter
                  </div>
                </div>

                <div className="space-y-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">Template Cepat</span>
                  <div className="flex flex-wrap gap-2">
                    {SQL_TEMPLATES.map(template => (
                      <button
                        key={template.label}
                        type="button"
                        onClick={() => applySqlTemplate(template.query)}
                        className="min-h-[40px] px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-bold text-slate-200"
                      >
                        {template.label}
                      </button>
                    ))}
                  </div>
                </div>

                {showSqlHistory && (
                  <div className="rounded-xl border border-slate-800 bg-slate-950 p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        Riwayat Query ({sqlHistory.length}/{SQL_HISTORY_LIMIT})
                      </span>
                      {sqlHistory.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setSqlHistory([]);
                            try {
                              localStorage.removeItem(SQL_HISTORY_KEY);
                            } catch (e) {
                              console.error('Gagal menghapus riwayat SQL:', e);
                            }
                            addToast('Riwayat query dibersihkan', 'info');
                          }}
                          className="text-[11px] font-bold text-red-300 hover:text-red-200 px-2 py-1 rounded border border-red-500/30 hover:bg-red-500/10"
                        >
                          Bersihkan
                        </button>
                      )}
                    </div>
                    {sqlHistory.length === 0 ? (
                      <p className="text-[11px] text-slate-500">Belum ada query yang dijalankan.</p>
                    ) : (
                      <div className="max-h-[220px] overflow-y-auto space-y-1.5">
                        {sqlHistory.map((item, index) => (
                          <button
                            key={`${item.at}-${index}`}
                            type="button"
                            onClick={() => {
                              setSqlQuery(item.query);
                              addToast('Query dari riwayat dimuat', 'info');
                            }}
                            className="w-full text-left px-2.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800"
                          >
                            <span className="font-mono text-[11px] text-slate-200 block truncate">{item.query}</span>
                            <span className="text-[10px] font-mono text-slate-500 block">{formatStageMoment(item.at)}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {isDangerousSql(sqlQuery) && (
                  <div className="rounded-lg border border-red-500/40 bg-red-950/40 px-3 py-2 text-[11px] font-semibold text-red-200 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>
                      Query ini mengubah data (INSERT, UPDATE, DELETE, atau DDL). Konfirmasi tambahan diminta sebelum
                      dijalankan.
                    </span>
                  </div>
                )}

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-2 px-3 py-1.5 bg-slate-950 rounded-lg border border-slate-800">
                      <span className="w-2 h-2 bg-emerald-400 rounded-full" aria-hidden="true" />
                      <span className="text-[11px] font-bold text-slate-300 uppercase tracking-wider">Supabase Connected</span>
                    </div>
                    {sqlLastRun && (
                      <div className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-950 rounded-lg border border-slate-800 font-mono text-[11px] text-slate-300 tabular-nums">
                        <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                        {sqlLastRun.durationMs} ms
                        {sqlLastRun.rowCount !== null && <span>• {sqlLastRun.rowCount} baris</span>}
                      </div>
                    )}
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <button
                      type="button"
                      disabled={isSqlLoading || !sqlQuery}
                      onClick={() => {
                        setSqlQuery('');
                        setSqlResult(null);
                        setSqlLastRun(null);
                        sqlEditorRef.current?.focus();
                      }}
                      className="min-h-[44px] flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 disabled:opacity-50"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                      Kosongkan
                    </button>
                    <button
                      type="button"
                      disabled={isSqlLoading || !sqlQuery.trim()}
                      onClick={() => requestSqlRun()}
                      className="min-h-[44px] flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white px-6 py-2.5 rounded-xl font-bold text-xs sm:text-sm active:scale-[0.98] transition-all"
                    >
                      {isSqlLoading ? (
                        <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      ) : (
                        <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                      )}
                      JALANKAN
                    </button>
                  </div>
                </div>
              </div>

              {sqlResult && (
                <div className="p-4 sm:p-6 bg-slate-950 border-t border-slate-800 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Database className={`w-4 h-4 ${sqlResult.success ? 'text-emerald-400' : 'text-red-400'}`} aria-hidden="true" />
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                        {sqlResult.success ? 'Hasil Query' : 'Query Gagal'}
                      </span>
                      {sqlResult.success && sqlTable && (
                        <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                          {sqlTable.total} baris, {sqlTable.columns.length} kolom
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {sqlResult.success && sqlTable && (
                        <div className="flex rounded-lg overflow-hidden border border-slate-700">
                          {(['table', 'json'] as const).map(view => (
                            <button
                              key={view}
                              type="button"
                              onClick={() => setSqlView(view)}
                              aria-pressed={sqlView === view}
                              className={`min-h-[36px] px-3 py-1.5 text-[11px] font-bold ${sqlView === view ? 'bg-slate-700 text-white' : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
                                }`}
                            >
                              {view === 'table' ? 'Tabel' : 'JSON'}
                            </button>
                          ))}
                        </div>
                      )}
                      {sqlResult.success && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => downloadSqlResult('csv')}
                            disabled={!sqlTable}
                            className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-bold text-slate-200 disabled:opacity-40"
                          >
                            CSV
                          </button>
                          <button
                            type="button"
                            onClick={() => downloadSqlResult('xlsx')}
                            disabled={!sqlTable}
                            className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-bold text-slate-200 disabled:opacity-40"
                          >
                            Excel
                          </button>
                          <button
                            type="button"
                            onClick={() => downloadSqlResult('json')}
                            className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-bold text-slate-200"
                          >
                            JSON
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {!sqlResult.success ? (
                    <pre className="p-4 rounded-xl overflow-auto max-h-[300px] font-mono text-xs bg-red-950/30 text-red-300 border border-red-500/30 whitespace-pre-wrap">
                      {sqlResult.error}
                    </pre>
                  ) : sqlTable && sqlView === 'table' ? (
                    <div className="rounded-xl overflow-hidden border border-slate-800">
                      <div className="overflow-auto max-h-[360px]">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-900 sticky top-0">
                            <tr>
                              {sqlTable.columns.map(column => (
                                <th
                                  key={column}
                                  className="px-3 py-2 font-mono text-[11px] font-bold text-slate-300 uppercase tracking-wider whitespace-nowrap border-b border-slate-800"
                                >
                                  {column}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-800">
                            {sqlTable.rows.map((row: any, rowIndex: number) => (
                              <tr key={rowIndex} className="hover:bg-slate-900/60">
                                {sqlTable.columns.map(column => {
                                  const value = row?.[column];
                                  const text =
                                    value === null || value === undefined
                                      ? 'null'
                                      : typeof value === 'object'
                                        ? JSON.stringify(value)
                                        : String(value);
                                  return (
                                    <td
                                      key={column}
                                      title={text}
                                      className="px-3 py-2 font-mono text-[11px] text-slate-200 whitespace-nowrap max-w-[280px] truncate"
                                    >
                                      {text}
                                    </td>
                                  );
                                })}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      {sqlTable.total > sqlTable.rows.length && (
                        <p className="px-3 py-2 text-[11px] text-slate-400 bg-slate-900 border-t border-slate-800">
                          Menampilkan {sqlTable.rows.length} dari {sqlTable.total} baris. Unduh CSV atau Excel untuk data
                          lengkap.
                        </p>
                      )}
                    </div>
                  ) : (
                    <pre className="p-4 rounded-xl overflow-auto max-h-[360px] font-mono text-xs bg-slate-900 text-slate-200 border border-slate-800">
                      {JSON.stringify(sqlResult.data, null, 2)}
                    </pre>
                  )}

                  {sqlResult.query && (
                    <p className="font-mono text-[11px] text-slate-500 truncate" title={sqlResult.query}>
                      {sqlResult.query}
                    </p>
                  )}
                </div>
              )}
            </div>
          </section>
        )}

        {activeSubTab === 'duplicate_sku' && (
          <section className="space-y-4">
            {/* Header Card */}
            <div className="bg-white p-4 sm:p-6 rounded-xl border border-slate-200 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 flex-shrink-0 bg-amber-50 text-amber-700 border border-amber-200 rounded-lg flex items-center justify-center">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">
                      Monitoring Duplikat SKU (Lintas Rak)
                    </h3>
                    <p className="text-xs text-slate-500 font-medium">
                      Menampilkan semua data di mana SKU yang sama tersimpan di lebih dari satu koordinat rak berbeda.
                    </p>
                  </div>
                </div>
              </div>

              {/* Selector Tahap Sumber & Tombol Simpan Universal */}
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-bold text-slate-800 uppercase tracking-wide block">
                      Pilih Sumber Data Tahap
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Pilih tahap mana saja yang akan dipindai. Pengaturan ini tersimpan secara universal di Supabase.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveDuplicateConfig}
                    disabled={isSavingDupConfig}
                    className="min-h-[40px] px-4 py-2 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-bold text-xs rounded-lg transition-colors flex items-center justify-center gap-2 shadow-xs shrink-0 disabled:opacity-50"
                  >
                    <Save className="w-4 h-4" />
                    <span>{isSavingDupConfig ? 'Menyimpan...' : 'Simpan Pengaturan'}</span>
                  </button>
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  {[
                    { key: 'inventory', label: 'Tahap 1' },
                    { key: 'inventory2', label: 'Tahap 2' },
                    { key: 'inventory3', label: 'Tahap 3' },
                    { key: 'inventory4', label: 'Tahap 4' },
                    { key: 'inventory5', label: 'Tahap 5' }
                  ].map(stage => {
                    const isChecked = duplicateStages.includes(stage.key);
                    return (
                      <button
                        key={stage.key}
                        type="button"
                        onClick={() => toggleDuplicateStage(stage.key)}
                        className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-bold transition-all border flex items-center gap-2 ${isChecked
                          ? 'bg-amber-500 text-white border-amber-600 shadow-xs'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                          }`}
                      >
                        <span className={`w-4 h-4 rounded-md flex items-center justify-center text-[10px] font-bold ${isChecked ? 'bg-white text-amber-700' : 'border border-slate-400'}`}>
                          {isChecked ? '✓' : ''}
                        </span>
                        <span>{stage.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Ringkasan & Pencarian */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                <div className="bg-amber-50/70 border border-amber-200/80 rounded-xl p-3">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800 block">Total Baris Duplikat</span>
                  <span className="font-mono text-xl font-black text-amber-950">{duplicateItems.length.toLocaleString('id-ID')}</span>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">SKU Tersebar</span>
                  <span className="font-mono text-xl font-black text-slate-900">{new Set(duplicateItems.map(i => (i.sku || '').toLowerCase())).size.toLocaleString('id-ID')}</span>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">Tahap Terpantau</span>
                  <span className="font-bold text-sm text-slate-900">{duplicateStages.length} Tahap Aktif</span>
                </div>
              </div>

              {/* Filter Search */}
              <div className="relative pt-2">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  placeholder="Cari SKU, Koordinat Rak, atau Penginput..."
                  value={duplicateSearch}
                  onChange={(e) => {
                    setDuplicateSearch(e.target.value);
                    setDuplicatePage(1);
                  }}
                  className="w-full min-h-[44px] pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium outline-none focus:bg-white focus:border-blue-600 focus:ring-1 focus:ring-blue-600 transition-all"
                />
              </div>
            </div>

            {/* Tabel 3 Kolom Utama */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="overflow-x-auto w-full">
                <table className="w-full min-w-[700px] text-left text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-600 uppercase tracking-wider">
                      <th className="px-4 py-3.5 w-1/4">1. Koordinat Rak</th>
                      <th className="px-4 py-3.5 w-2/5">2. SKU Terisi</th>
                      <th className="px-4 py-3.5 w-1/4">3. Penginput</th>
                      <th className="px-4 py-3.5 text-center w-24">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {paginatedDuplicates.length > 0 ? (
                      paginatedDuplicates.map((item) => {
                        const historyList = Array.isArray(item.editHistory) ? item.editHistory : [];
                        const lastEdit = historyList.length > 0 ? historyList[0] : null;

                        return (
                          <tr key={`${item._stageTable}-${item.id}`} className="hover:bg-amber-50/30 transition-colors">
                            {/* Kolom 1: Koordinat Rak */}
                            <td className="px-4 py-3.5 align-top">
                              <div className="flex flex-col gap-1">
                                <span className="font-mono font-bold text-sm bg-blue-50 text-blue-800 border border-blue-200 px-2.5 py-1 rounded-md inline-block w-fit">
                                  {item.shelfId}
                                </span>
                                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                                  {item._stageLabel}
                                </span>
                              </div>
                            </td>

                            {/* Kolom 2: SKU Terisi */}
                            <td className="px-4 py-3.5 align-top">
                              <div className="text-sm font-bold text-slate-900 leading-snug break-words">
                                {item.sku}
                              </div>
                            </td>

                            {/* Kolom 3: Penginput */}
                            <td className="px-4 py-3.5 align-top">
                              <div className="space-y-1">
                                <div className="text-xs font-mono font-semibold text-slate-800 break-all">
                                  {item.userEmail || '-'}
                                </div>
                                <div className="text-[11px] text-slate-500 font-mono">
                                  {item.timestamp ? new Intl.DateTimeFormat('id-ID', {
                                    day: '2-digit', month: 'short', year: 'numeric',
                                    hour: '2-digit', minute: '2-digit'
                                  }).format(new Date(item.timestamp)) : '-'}
                                </div>
                                {lastEdit && (
                                  <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-medium mt-0.5" title={`Sebelumnya diinput oleh: ${lastEdit.previous_user}`}>
                                    <History className="w-3 h-3 shrink-0" />
                                    <span>Diedit: {lastEdit.edited_by}</span>
                                  </div>
                                )}
                              </div>
                            </td>

                            {/* Aksi: Edit & Hapus */}
                            <td className="px-4 py-3.5 align-top text-center">
                              <div className="flex items-center justify-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openEditDuplicate(item)}
                                  className="min-h-[38px] min-w-[38px] flex items-center justify-center text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors border border-transparent hover:border-blue-200"
                                  title="Edit / Revisi Pemetaan Duplikat"
                                >
                                  <Edit3 className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteDuplicate(item)}
                                  className="min-h-[38px] min-w-[38px] flex items-center justify-center text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors border border-transparent hover:border-rose-200"
                                  title="Hapus Baris Duplikat Ini"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={4} className="py-12 text-center text-slate-400 font-medium text-xs">
                          {duplicateSearch
                            ? 'Tidak ada data duplikat yang cocok dengan pencarian.'
                            : 'Bagus! Tidak terdeteksi adanya SKU yang terduplikasi di koordinat rak berbeda pada tahap yang dipilih.'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              {totalDuplicatePages > 1 && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3 border-t border-slate-200 bg-slate-50 text-xs">
                  <span className="text-slate-600 font-medium">
                    Halaman <strong className="text-slate-900">{duplicatePage}</strong> dari {totalDuplicatePages} ({filteredDuplicates.length} data)
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={duplicatePage === 1}
                      onClick={() => setDuplicatePage(p => Math.max(1, p - 1))}
                      className="min-h-[44px] flex-1 sm:flex-none px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 font-bold"
                    >
                      Sebelumnya
                    </button>
                    <button
                      type="button"
                      disabled={duplicatePage === totalDuplicatePages}
                      onClick={() => setDuplicatePage(p => Math.min(totalDuplicatePages, p + 1))}
                      className="min-h-[44px] flex-1 sm:flex-none px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 font-bold"
                    >
                      Selanjutnya
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Revisi Pemetaan Duplikat */}
            {editingDupItem && (
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Revisi Pemetaan Duplikat"
                className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-slate-900/55"
              >
                <div className="bg-white rounded-2xl max-w-lg w-full p-5 sm:p-6 shadow-xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                        <Edit3 className="w-4 h-4" aria-hidden="true" />
                      </div>
                      <div>
                        <h4 className="font-bold text-sm text-slate-900">Revisi Pemetaan Duplikat</h4>
                        <span className="text-xs text-slate-600 font-medium">Target: {editingDupItem._stageLabel}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label="Tutup modal revisi duplikat"
                      onClick={() => setEditingDupItem(null)}
                      className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl"
                    >
                      <X className="w-5 h-5" aria-hidden="true" />
                    </button>
                  </div>

                  <form onSubmit={handleSaveDuplicateEdit} className="space-y-3">
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block mb-1">1. Kolom ID</label>
                        <input
                          type="text"
                          required
                          value={editDupForm.idPart}
                          onChange={(e) => setEditDupForm(p => ({ ...p, idPart: e.target.value.toUpperCase() }))}
                          placeholder="A1, B2..."
                          className="w-full min-h-[44px] px-3 border border-slate-300 rounded-xl font-mono font-bold text-sm uppercase"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block mb-1">2. Rak</label>
                        <input
                          type="text"
                          required
                          value={editDupForm.rakPart}
                          onChange={(e) => setEditDupForm(p => ({ ...p, rakPart: e.target.value }))}
                          placeholder="01, 02..."
                          className="w-full min-h-[44px] px-3 border border-slate-300 rounded-xl font-mono font-bold text-sm"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block mb-1">3. Kemasan</label>
                        <input
                          type="text"
                          value={editDupForm.kemasanPart}
                          onChange={(e) => setEditDupForm(p => ({ ...p, kemasanPart: e.target.value.toUpperCase() }))}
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
                        value={editDupForm.sku}
                        onChange={(e) => setEditDupForm(p => ({ ...p, sku: e.target.value }))}
                        className="w-full min-h-[44px] px-3 border border-slate-300 rounded-xl font-bold text-sm"
                      />
                    </div>

                    <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-3 text-xs space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-1 text-blue-900 font-medium">
                        <span>Penginput Semula:</span>
                        <span className="font-mono font-bold break-all">{editingDupItem.userEmail}</span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-1 text-blue-900 font-medium">
                        <span>Penginput Pembaruan:</span>
                        <span className="font-mono font-bold text-blue-800 break-all">{user.email} (Anda)</span>
                      </div>
                      <p className="text-[11px] text-blue-800 pt-1 border-t border-blue-200">
                        *Kolom penginput otomatis diperbarui ke email Anda dan jejak penginput sebelumnya tersimpan di riwayat revisi.
                      </p>
                    </div>

                    <div className="pt-2 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingDupItem(null)}
                        className="min-h-[44px] px-4 py-2 border border-slate-300 text-slate-700 rounded-xl font-bold text-xs hover:bg-slate-50"
                      >
                        Batal
                      </button>
                      <button
                        type="submit"
                        disabled={isSavingDupEdit}
                        className="min-h-[44px] px-5 py-2 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-xl font-bold text-xs disabled:opacity-50"
                      >
                        {isSavingDupEdit ? 'Menyimpan...' : 'Simpan Revisi'}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </section>
        )}

      </main>

      {/* Admin Session Footer Bar (Dalam Aliran Halaman agar Tidak Menutup Konten Mobile) */}
      <footer className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pb-6 w-full">
        <div className="bg-slate-900 text-slate-200 px-4 py-2.5 rounded-xl border border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 bg-emerald-400 rounded-full shrink-0" aria-hidden="true" />
            <span className="font-bold uppercase tracking-wider text-[11px]">Sesi Admin Aktif</span>
          </div>
          <span className="font-mono text-[11px] text-slate-300 truncate max-w-full">{user.email}</span>
        </div>
      </footer>

      {pendingSql && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Konfirmasi query yang mengubah data"
          className="fixed inset-0 z-[210] flex items-center justify-center p-4 bg-slate-900/70"
        >
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 sm:p-6 shadow-xl border border-slate-200 space-y-4 max-h-[88vh] flex flex-col">
            <div className="flex items-start gap-3 shrink-0">
              <div className="w-11 h-11 bg-red-50 border border-red-200 text-red-700 rounded-xl flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900">Query Ini Mengubah Database</h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Perintah ini dapat menulis atau menghapus data permanen. Periksa kembali sebelum menjalankan.
                </p>
              </div>
            </div>

            <pre className="p-3 bg-slate-950 text-emerald-300 rounded-xl overflow-auto max-h-[200px] font-mono text-xs whitespace-pre-wrap">
              {pendingSql}
            </pre>

            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 pt-1 shrink-0">
              <button
                type="button"
                onClick={() => setPendingSql(null)}
                disabled={isSqlLoading}
                className="min-h-[44px] px-4 py-2 border border-slate-300 text-slate-700 rounded-xl font-bold text-xs hover:bg-slate-50 disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => executeSql(pendingSql)}
                disabled={isSqlLoading}
                className="min-h-[44px] px-5 py-2 bg-red-600 hover:bg-red-700 active:bg-red-800 text-white rounded-xl font-bold text-xs disabled:opacity-50"
              >
                {isSqlLoading ? 'Menjalankan...' : 'Ya, Jalankan'}
              </button>
            </div>
          </div>
        </div>
      )}

      {pendingMappingStage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Konfirmasi perubahan tahap pemetaan"
          className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-slate-900/60"
        >
          <div className="bg-white rounded-2xl max-w-md w-full p-5 sm:p-6 shadow-xl border border-slate-200 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 bg-amber-50 border border-amber-200 text-amber-700 rounded-xl flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900">Ubah Tahap Tujuan Pemetaan?</h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Semua scan masuk dari Stasiun Pemetaan akan langsung disimpan ke{' '}
                  <span className="font-bold text-slate-900">{getStageLabel(pendingMappingStage)}</span>, menggantikan{' '}
                  <span className="font-bold text-slate-900">{getStageLabel(selectedMappingStage)}</span>. Perubahan ini
                  berlaku untuk seluruh operator aktif.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                <span className="text-slate-500 block font-medium">Tahap saat ini</span>
                <span className="font-mono font-bold text-slate-900">{getStageLabel(selectedMappingStage)}</span>
              </div>
              <div className="p-2.5 rounded-lg bg-blue-50 border border-blue-200">
                <span className="text-blue-700 block font-medium">Tahap baru</span>
                <span className="font-mono font-bold text-blue-900">{getStageLabel(pendingMappingStage)}</span>
              </div>
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPendingMappingStage(null)}
                disabled={isSavingMappingStage}
                className="min-h-[44px] px-4 py-2 border border-slate-300 text-slate-700 rounded-xl font-bold text-xs hover:bg-slate-50 disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => applyMappingStage(pendingMappingStage)}
                disabled={isSavingMappingStage}
                className="min-h-[44px] px-5 py-2 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-xl font-bold text-xs disabled:opacity-50"
              >
                {isSavingMappingStage ? 'Menyimpan...' : 'Ya, Pindahkan'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

const MapPin = ({ className }: { className?: string }) => (
  <svg className={className} xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" /><circle cx="12" cy="10" r="3" /></svg>
);
