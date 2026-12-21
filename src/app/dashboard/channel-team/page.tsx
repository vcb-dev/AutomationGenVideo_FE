'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Search, Plus, X, Loader2, Link as LinkIcon,
  Facebook, Instagram, Music2, Youtube, Globe,
  Pencil, Trash2, ExternalLink, Building2,
  ChevronDown, SlidersHorizontal, Sparkles, Users, Filter
} from 'lucide-react';
import { SiThreads } from 'react-icons/si';

import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import { useAuthStore } from '@/store/auth-store';
import { UserRole } from '@/types/auth';
import { fetchWithAuth } from '@/lib/api-client';
import type { Team } from '@/types/task-auto';
import { SapoTiktokSyncModal } from '../social/channels/components/SapoTiktokSyncModal';

interface Channel {
  id: string;
  name: string;
  platform?: string | null;
  channel_id?: string | null;
  link_channel?: string | null;
  status?: string | null;
  team_name?: string | null;
  owner_name?: string | null;
  team?: { id: string; name: string } | null;
  owner?: { id: string; full_name: string; email: string } | null;
  created_at: string;
  updated_at: string;
}

interface ChannelFormData {
  name: string; platform: string;
  link_channel: string; status: string;
  owner_id: string; team_id: string;
}

interface OwnerOption {
  id: string;
  full_name: string;
  email: string;
  team?: string | null;
}

const EMPTY_FORM: ChannelFormData = {
  name: '', platform: 'facebook',
  link_channel: '', status: 'đang hoạt động',
  owner_id: '', team_id: '',
};

const PLATFORMS = [
  { value: 'all',       label: 'Tất cả',    icon: Globe,     iconColor: 'text-slate-400',  pillBg: 'bg-slate-100',   pillText: 'text-slate-600',  activeBg: 'bg-slate-800 text-white'  },
  { value: 'facebook',  label: 'Facebook',  icon: Facebook,  iconColor: 'text-blue-500',   pillBg: 'bg-blue-50',     pillText: 'text-blue-700',   activeBg: 'bg-blue-600 text-white'   },
  { value: 'instagram', label: 'Instagram', icon: Instagram, iconColor: 'text-fuchsia-500', pillBg: 'bg-fuchsia-50', pillText: 'text-fuchsia-700', activeBg: 'bg-fuchsia-600 text-white' },
  { value: 'tiktok',    label: 'TikTok',    icon: Music2,    iconColor: 'text-slate-700',  pillBg: 'bg-slate-100',   pillText: 'text-slate-700',  activeBg: 'bg-slate-700 text-white'  },
  { value: 'youtube',   label: 'YouTube',   icon: Youtube,   iconColor: 'text-red-500',    pillBg: 'bg-red-50',      pillText: 'text-red-700',    activeBg: 'bg-red-600 text-white'    },
  { value: 'threads',   label: 'Threads',   icon: SiThreads, iconColor: 'text-slate-900',  pillBg: 'bg-zinc-100',    pillText: 'text-zinc-900',   activeBg: 'bg-zinc-900 text-white'   },
];

const STATUS_MAP: Record<string, { label: string; dot: string; bg: string; text: string }> = {
  'đang hoạt động':  { label: 'Đang hoạt động',  dot: 'bg-emerald-500', bg: 'bg-emerald-100', text: 'text-emerald-800' },
  'ngừng hoạt động': { label: 'Ngừng hoạt động', dot: 'bg-red-500',     bg: 'bg-red-100',     text: 'text-red-800'    },
  'tạm ngừng':       { label: 'Tạm ngừng',       dot: 'bg-orange-400',  bg: 'bg-orange-100',  text: 'text-orange-800' },
  'hủy kênh':        { label: 'Hủy kênh',        dot: 'bg-slate-500',   bg: 'bg-slate-200',   text: 'text-slate-700'  },
};

const STATUS_OPTIONS = [
  { value: 'all', label: 'Tất cả trạng thái' },
  { value: 'đang hoạt động',  label: 'Đang hoạt động'  },
  { value: 'tạm ngừng',       label: 'Tạm ngừng'       },
  { value: 'ngừng hoạt động', label: 'Ngừng hoạt động' },
  { value: 'hủy kênh',        label: 'Hủy kênh'        },
];

function getPlatform(v?: string | null) {
  return PLATFORMS.find(p => p.value === v?.toLowerCase()) ?? PLATFORMS[0];
}
function getStatus(v?: string | null) {
  return STATUS_MAP[v?.toLowerCase() ?? ''] ?? { label: v ?? '—', dot: 'bg-slate-400', bg: 'bg-slate-100', text: 'text-slate-500' };
}

const ALL_ORG_FILTER = 'all';
const UNASSIGNED_FILTER = '__unassigned__';

function normalizeFilterValue(value?: string | null) {
  return value?.trim().toLocaleLowerCase('vi') ?? '';
}

function getChannelTeamName(channel: Channel) {
  return channel.team_name?.trim() || channel.team?.name?.trim() || '';
}

function getChannelOwnerName(channel: Channel) {
  return channel.owner_name?.trim() || channel.owner?.full_name?.trim() || '';
}

function getTeamFilterValue(channel: Channel) {
  return normalizeFilterValue(getChannelTeamName(channel)) || UNASSIGNED_FILTER;
}

function getMemberFilterValue(channel: Channel) {
  const team = getTeamFilterValue(channel);
  const owner = normalizeFilterValue(getChannelOwnerName(channel)) || UNASSIGNED_FILTER;
  return `${team}::${owner}`;
}

export default function InternalChannelsPage() {
  const { token, user } = useAuthStore();
  const apiUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/api').replace(/\/$/, '');
  const isLeader = (user as any)?.roles?.includes(UserRole.LEADER);
  const isAdmin = (user as any)?.roles?.includes(UserRole.ADMIN);
  const isManager = (user as any)?.roles?.includes(UserRole.MANAGER);
  // ADMIN/MANAGER có toàn quyền sửa/xóa kênh, không giới hạn team (khớp quyền BE)
  const canManage = isLeader || isAdmin || isManager;
  const canFilterOrganization = isAdmin || isManager;
  const userTeam = (user as any)?.team ?? null;
  const userId = (user as any)?.id ?? null;

  const [channels,      setChannels]      = useState<Channel[]>([]);
  const [loading,       setLoading]       = useState(true);
  const [search,        setSearch]        = useState('');
  const [platFilter,    setPlatFilter]    = useState('all');
  const [statusFilter,  setStatusFilter]  = useState('all');
  const [teamFilter,    setTeamFilter]    = useState(ALL_ORG_FILTER);
  const [memberFilter,  setMemberFilter]  = useState(ALL_ORG_FILTER);
  const [showStatusDrop, setShowStatusDrop] = useState(false);
  const [showModal,     setShowModal]     = useState(false);
  const [editTarget,    setEditTarget]    = useState<Channel | null>(null);
  const [form,          setForm]          = useState<ChannelFormData>(EMPTY_FORM);
  const [saving,        setSaving]        = useState(false);
  const [deleteTarget,  setDeleteTarget]  = useState<Channel | null>(null);
  const [deleting,      setDeleting]      = useState(false);
  const [teamMembers,   setTeamMembers]   = useState<OwnerOption[]>([]);
  const [assignTeams,   setAssignTeams]   = useState<Team[]>([]);

  const [showMetaModal, setShowMetaModal] = useState(false);
  const [showSapoTiktokModal, setShowSapoTiktokModal] = useState(false);
  const [metaAccounts,  setMetaAccounts]  = useState<any[]>([]);
  const [loadingMeta,   setLoadingMeta]   = useState(false);
  const [selectedMetaIds, setSelectedMetaIds] = useState<string[]>([]);
  const [importingMeta, setImportingMeta] = useState(false);

  const openMetaImport = async () => {
    setShowMetaModal(true);
    setLoadingMeta(true);
    try {
      const res = await fetchWithAuth(`${apiUrl}/channels/meta-connected`);
      if (res.ok) {
        const data = await res.json();
        setMetaAccounts(data || []);
      }
    } catch {
      toast.error('Không thể tải danh sách kênh Meta');
    } finally {
      setLoadingMeta(false);
    }
  };

  const toggleSelectMeta = (id: string) => {
    setSelectedMetaIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const handleImportMetaSubmit = async () => {
    if (selectedMetaIds.length === 0) {
      toast.error('Vui lòng chọn ít nhất 1 kênh để nhập');
      return;
    }
    setImportingMeta(true);
    try {
      const selected = metaAccounts
        .filter(a => selectedMetaIds.includes(a.id))
        .map(a => ({
          platform: a.platform,
          name: a.name,
          channel_id: a.platform_id || a.id,
          link_channel: a.extra_data?.link || (a.platform === 'FACEBOOK' ? `https://facebook.com/${a.platform_id?.replace(/^page_/, '')}` : null),
        }));
      const res = await fetchWithAuth(`${apiUrl}/channels/import-from-meta`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channels: selected }),
      });
      const data = await res.json();
      if (res.ok) {
        toast.success(`Đã nhập thành công ${data.count} kênh vào đội nhóm!`);
        setShowMetaModal(false);
        setSelectedMetaIds([]);
        fetchChannels();
      } else {
        toast.error(data.message || 'Lỗi nhập kênh');
      }
    } catch {
      toast.error('Có lỗi xảy ra khi nhập kênh');
    } finally {
      setImportingMeta(false);
    }
  };


  const statusDropRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (statusDropRef.current && !statusDropRef.current.contains(e.target as Node))
        setShowStatusDrop(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const fetchChannels = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetchWithAuth(`${apiUrl}/channels`);
      if (!res.ok) return;
      const data: Channel[] = await res.json();
      const teamFiltered = (!isAdmin && !isManager && userTeam)
        ? data.filter(c => c.team?.name?.toLowerCase() === userTeam.toLowerCase())
        : data;
      setChannels(teamFiltered);
    } catch { toast.error('Không thể tải danh sách kênh'); }
    finally { setLoading(false); }
  }, [apiUrl, userTeam, isAdmin, isManager]);

  useEffect(() => { fetchChannels(); }, [fetchChannels]);

  // Chủ kênh (owner) cũng được sửa/xóa kênh của chính mình dù không phải LEADER (khớp quyền BE)
  const isOwnChannel = (ch: Channel) => !!userId && ch.owner?.id === userId;
  const canManageChannel = (ch: Channel) => canManage || isOwnChannel(ch);
  // Có cần hiển thị cột "Thao tác" không: LEADER/ADMIN/MANAGER luôn có, hoặc user sở hữu ít nhất 1 kênh
  const showActionsCol = canManage || channels.some(isOwnChannel);

  // Danh sách member để chọn chủ kênh (owner) khi sửa — LEADER chỉ thấy team mình,
  // ADMIN/MANAGER thấy toàn bộ user (BE tự lọc theo role gọi API).
  useEffect(() => {
    if (!showActionsCol) return;
    (async () => {
      try {
        const res = await fetchWithAuth(`${apiUrl}/users/team-members`);
        if (!res.ok) return;
        setTeamMembers(await res.json());
      } catch { /* không chặn UI nếu tải danh sách member thất bại */ }
    })();
  }, [apiUrl, token, showActionsCol]);

  // Team + thành viên để ADMIN/MANAGER chọn team và người cầm kênh khi thêm kênh
  useEffect(() => {
    if (!canFilterOrganization) return;
    (async () => {
      try {
        const res = await fetchWithAuth(`${apiUrl}/task-auto/teams`);
        if (!res.ok) return;
        const data: Team[] = await res.json();
        setAssignTeams(Array.isArray(data) ? data.filter(t => t.is_active !== false) : []);
      } catch { /* không chặn UI nếu tải danh sách team thất bại */ }
    })();
  }, [apiUrl, canFilterOrganization]);

  // ─── FILTER LOGIC ───
  const teamOptions = useMemo(() => {
    const options = new Map<string, { value: string; label: string; count: number }>();
    channels.forEach(channel => {
      const value = getTeamFilterValue(channel);
      const label = getChannelTeamName(channel) || 'Chưa gán team';
      const current = options.get(value);
      options.set(value, { value, label: current?.label ?? label, count: (current?.count ?? 0) + 1 });
    });
    return [...options.values()].sort((a, b) => {
      if (a.value === UNASSIGNED_FILTER) return 1;
      if (b.value === UNASSIGNED_FILTER) return -1;
      return a.label.localeCompare(b.label, 'vi');
    });
  }, [channels]);

  const teamScopedChannels = useMemo(
    () => channels.filter(channel =>
      teamFilter === ALL_ORG_FILTER || getTeamFilterValue(channel) === teamFilter,
    ),
    [channels, teamFilter],
  );

  const memberOptions = useMemo(() => {
    const options = new Map<string, { value: string; label: string; teamName: string; count: number }>();
    teamScopedChannels.forEach(channel => {
      const value = getMemberFilterValue(channel);
      const label = getChannelOwnerName(channel) || 'Chưa gán thành viên';
      const teamName = getChannelTeamName(channel) || 'Chưa gán team';
      const current = options.get(value);
      options.set(value, {
        value,
        label: current?.label ?? label,
        teamName: current?.teamName ?? teamName,
        count: (current?.count ?? 0) + 1,
      });
    });
    return [...options.values()].sort((a, b) => {
      const aUnassigned = a.value.endsWith(`::${UNASSIGNED_FILTER}`);
      const bUnassigned = b.value.endsWith(`::${UNASSIGNED_FILTER}`);
      if (aUnassigned !== bUnassigned) return aUnassigned ? 1 : -1;
      return a.label.localeCompare(b.label, 'vi') || a.teamName.localeCompare(b.teamName, 'vi');
    });
  }, [teamScopedChannels]);

  useEffect(() => {
    if (
      canFilterOrganization &&
      teamFilter !== ALL_ORG_FILTER &&
      !teamOptions.some(option => option.value === teamFilter)
    ) {
      setTeamFilter(ALL_ORG_FILTER);
      setMemberFilter(ALL_ORG_FILTER);
    }
  }, [canFilterOrganization, teamFilter, teamOptions]);

  useEffect(() => {
    if (
      canFilterOrganization &&
      memberFilter !== ALL_ORG_FILTER &&
      !memberOptions.some(option => option.value === memberFilter)
    ) {
      setMemberFilter(ALL_ORG_FILTER);
    }
  }, [canFilterOrganization, memberFilter, memberOptions]);

  const organizationFilteredChannels = useMemo(
    () => teamScopedChannels.filter(channel =>
      memberFilter === ALL_ORG_FILTER || getMemberFilterValue(channel) === memberFilter,
    ),
    [teamScopedChannels, memberFilter],
  );

  const filtered = organizationFilteredChannels.filter(c => {
    const okPlat   = platFilter === 'all'   || c.platform?.toLowerCase() === platFilter;
    const okStatus = statusFilter === 'all' || c.status?.toLowerCase() === statusFilter;
    const q        = normalizeFilterValue(search);
    const okSearch = !q
      || normalizeFilterValue(c.name).includes(q)
      || normalizeFilterValue(getChannelOwnerName(c)).includes(q)
      || normalizeFilterValue(getChannelTeamName(c)).includes(q)
      || normalizeFilterValue(c.platform).includes(q);
    return okPlat && okStatus && okSearch;
  });

  // Count theo status (dùng base sau khi lọc team, thành viên và platform)
  const afterPlatform = organizationFilteredChannels.filter(c =>
    platFilter === 'all' || c.platform?.toLowerCase() === platFilter,
  );

  const openCreate = () => { setEditTarget(null); setForm(EMPTY_FORM); setShowModal(true); };
  const openEdit   = (ch: Channel) => {
    setEditTarget(ch);
    setForm({ name: ch.name, platform: ch.platform ?? 'facebook',
      link_channel: ch.link_channel ?? '', status: ch.status ?? 'đang hoạt động',
      owner_id: ch.owner?.id ?? '', team_id: ch.team?.id ?? '' });
    setShowModal(true);
  };
  const closeModal = () => { if (saving) return; setShowModal(false); setEditTarget(null); };

  // Owner khả dụng để gán = member cùng team với kênh; luôn giữ owner hiện tại trong danh sách
  // dù họ không (còn) khớp filter, để không làm mất lựa chọn đang hiển thị.
  const ownerOptions: OwnerOption[] = (() => {
    if (!editTarget) return [];
    const teamName = editTarget.team?.name?.toLowerCase();
    const base = teamMembers.filter(m => !teamName || m.team?.toLowerCase() === teamName);
    const current = editTarget.owner;
    if (current && !base.some(m => m.id === current.id)) {
      return [{ id: current.id, full_name: current.full_name, email: current.email }, ...base];
    }
    return base;
  })();

  // Thêm kênh (ADMIN/MANAGER): người cầm kênh chọn trong thành viên của team đã chọn
  const canAssignOnCreate = !editTarget && canFilterOrganization;
  const createOwnerOptions: OwnerOption[] = (assignTeams.find(t => t.id === form.team_id)?.members ?? [])
    .flatMap(m => (m.user ? [{ id: m.user.id, full_name: m.user.full_name, email: m.user.email }] : []))
    .sort((a, b) => a.full_name.localeCompare(b.full_name, 'vi'));
  const missingAssignment = canAssignOnCreate && (!form.team_id || !form.owner_id);

  const clearOrganizationFilters = () => {
    setTeamFilter(ALL_ORG_FILTER);
    setMemberFilter(ALL_ORG_FILTER);
  };
  const clearAllFilters = () => {
    setSearch('');
    setPlatFilter('all');
    setStatusFilter('all');
    clearOrganizationFilters();
  };
  const hasOrganizationFilter = teamFilter !== ALL_ORG_FILTER || memberFilter !== ALL_ORG_FILTER;
  const hasFilter = Boolean(search) || platFilter !== 'all' || statusFilter !== 'all' || hasOrganizationFilter;

  const handleSave = async () => {
    if (!form.name.trim()) { toast.error('Tên kênh không được để trống'); return; }
    if (canAssignOnCreate && !form.team_id) { toast.error('Vui lòng chọn team'); return; }
    if (canAssignOnCreate && !form.owner_id) { toast.error('Vui lòng chọn người cầm kênh'); return; }
    setSaving(true);
    try {
      const isEdit = !!editTarget;
      // Sửa: owner_id để trống nghĩa là "không đổi chủ kênh", team không đổi được.
      // Thêm: chỉ ADMIN/MANAGER gửi team_id + owner_id; role khác BE tự gán theo người tạo.
      const { owner_id, team_id, ...rest } = form;
      const body: Record<string, string> = isEdit
        ? (owner_id ? { ...rest, owner_id } : rest)
        : (canAssignOnCreate ? { ...rest, team_id, owner_id } : rest);
      const res = await fetchWithAuth(
        isEdit ? `${apiUrl}/channels/${editTarget!.id}` : `${apiUrl}/channels`,
        { method: isEdit ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body) },
      );
      const data = await res.json();
      if (!res.ok) { toast.error(data.message || 'Lưu thất bại'); return; }
      toast.success(isEdit ? 'Đã cập nhật kênh' : 'Đã thêm kênh mới');
      closeModal(); fetchChannels();
    } catch { toast.error('Có lỗi xảy ra'); }
    finally { setSaving(false); }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetchWithAuth(`${apiUrl}/channels/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) { toast.error(data.message || 'Xóa thất bại'); return; }
      toast.success('Đã xóa kênh'); setDeleteTarget(null); fetchChannels();
    } catch { toast.error('Có lỗi xảy ra'); }
    finally { setDeleting(false); }
  };

  const inputCls = "w-full px-4 py-3.5 bg-slate-50 border-2 border-slate-200 rounded-2xl text-base text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-indigo-400 focus:bg-white transition-all";
  const labelCls = "block text-sm font-bold text-slate-600 mb-2 tracking-wide";

  return (
    <div className="min-h-screen bg-slate-50 pb-24">

      {/* ─── HERO HEADER ─── */}
      <div className="bg-white border-b border-slate-200 shadow-sm sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 pt-6 pb-0">

          {/* Top row */}
          <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-4 mb-6">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-indigo-600 flex items-center justify-center shadow-lg shadow-indigo-200 flex-shrink-0">
                <Building2 className="w-7 h-7 text-white" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-slate-900 leading-tight">Kênh nội bộ</h1>
                <p className="text-base text-slate-400 mt-1">
                  {userTeam
                    ? <span>Team <span className="font-semibold text-slate-600">{userTeam}</span> · {channels.length} kênh</span>
                    : `${channels.length} kênh đang quản lý`}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1 w-full xl:w-auto">
              {/* Search */}
              <div className="relative w-full sm:w-auto">
                <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
                <input
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="Tìm kênh, thành viên, team…"
                  className="pl-11 pr-10 py-3 bg-slate-50 border-2 border-slate-200 rounded-xl text-base text-slate-700 placeholder:text-slate-400 focus:outline-none focus:border-indigo-400 focus:bg-white w-full sm:w-72 transition-all"
                />
                {search && (
                  <button onClick={() => setSearch('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
              {canManage && (
                <div className="flex flex-wrap items-center gap-2">
                  <button onClick={openMetaImport}
                    className="flex items-center gap-2 px-4 py-3 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-sm font-bold rounded-xl transition-all active:scale-95 whitespace-nowrap">
                    <Sparkles className="w-4 h-4 text-blue-600" />
                    Nhập từ Meta
                  </button>
                  <button onClick={() => setShowSapoTiktokModal(true)}
                    className="flex items-center gap-2 px-4 py-3 bg-slate-900 hover:bg-black text-white text-sm font-bold rounded-xl transition-all active:scale-95 whitespace-nowrap shadow-sm">
                    <Sparkles className="w-4 h-4 text-pink-400" />
                    Nhập TikTok (Sapo)
                  </button>
                  <button onClick={openCreate}
                    className="flex items-center gap-2.5 px-5 py-3 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold rounded-xl transition-all shadow-lg shadow-indigo-200 active:scale-95 whitespace-nowrap">
                    <Plus className="w-4 h-4" />
                    Thêm kênh
                  </button>
                </div>
              )}

            </div>
          </div>

          {/* Platform filter tabs */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
            {PLATFORMS.map(p => {
              const count = p.value === 'all' ? organizationFilteredChannels.length
                : organizationFilteredChannels.filter(c => c.platform?.toLowerCase() === p.value).length;
              const active = platFilter === p.value;
              return (
                <button key={p.value} onClick={() => setPlatFilter(p.value)}
                  className={`flex items-center gap-2.5 px-5 py-3.5 rounded-t-xl text-base font-bold whitespace-nowrap border-b-2 transition-all
                    ${active
                      ? 'bg-indigo-50 text-indigo-700 border-indigo-600'
                      : 'bg-transparent text-slate-500 border-transparent hover:text-slate-800 hover:bg-slate-50'}`}>
                  <p.icon className={`w-5 h-5 ${active ? 'text-indigo-600' : p.iconColor}`} />
                  {p.label}
                  <span className={`text-sm px-2.5 py-0.5 rounded-full font-bold
                    ${active ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-500'}`}>
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ─── CONTENT ─── */}
      <div className="max-w-6xl mx-auto px-4 sm:px-8 pt-8">

        {/* Bộ lọc phạm vi — ADMIN/MANAGER nhìn thấy dữ liệu của tất cả team */}
        {canFilterOrganization && !loading && channels.length > 0 && (
          <div className="mb-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex flex-col lg:flex-row lg:items-end gap-4">
              <div className="flex items-center gap-3 lg:pb-2">
                <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center flex-shrink-0">
                  <Filter className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-800">Lọc phạm vi quản lý</p>
                  <p className="text-xs text-slate-400 mt-0.5">Chọn team trước để thu hẹp danh sách thành viên</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1">
                <div>
                  <label htmlFor="channel-team-filter" className="block text-xs font-bold text-slate-500 mb-1.5">
                    Team
                  </label>
                  <div className="relative">
                    <select
                      id="channel-team-filter"
                      value={teamFilter}
                      onChange={e => {
                        setTeamFilter(e.target.value);
                        setMemberFilter(ALL_ORG_FILTER);
                      }}
                      className="w-full min-h-11 appearance-none rounded-xl border border-slate-200 bg-slate-50 pl-3.5 pr-10 text-sm font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400"
                    >
                      <option value={ALL_ORG_FILTER}>Tất cả team ({teamOptions.length})</option>
                      {teamOptions.map(option => (
                        <option key={option.value} value={option.value}>
                          {option.label} ({option.count} kênh)
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                <div>
                  <label htmlFor="channel-member-filter" className="block text-xs font-bold text-slate-500 mb-1.5">
                    Thành viên
                  </label>
                  <div className="relative">
                    <Users className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      id="channel-member-filter"
                      value={memberFilter}
                      onChange={e => setMemberFilter(e.target.value)}
                      className="w-full min-h-11 appearance-none rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-10 text-sm font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400"
                    >
                      <option value={ALL_ORG_FILTER}>Tất cả thành viên ({memberOptions.length})</option>
                      {memberOptions.map(option => (
                        <option key={option.value} value={option.value}>
                          {option.label}{teamFilter === ALL_ORG_FILTER ? ` · ${option.teamName}` : ''} ({option.count} kênh)
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between lg:justify-end gap-3 lg:pb-2">
                <span className="text-sm text-slate-500 whitespace-nowrap">
                  <strong className="text-slate-800">{organizationFilteredChannels.length}</strong> kênh
                </span>
                {hasOrganizationFilter && (
                  <button
                    type="button"
                    onClick={clearOrganizationFilters}
                    className="min-h-11 px-3.5 rounded-xl border border-indigo-200 bg-indigo-50 text-sm font-bold text-indigo-700 hover:bg-indigo-100 transition-colors whitespace-nowrap"
                  >
                    Xóa lọc nhóm
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Loading */}
        {loading && (
          <div className="space-y-3">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="h-20 rounded-2xl bg-white border border-slate-100 animate-pulse" />
            ))}
          </div>
        )}

        {/* Empty */}
        {!loading && channels.length === 0 && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
            className="flex flex-col items-center justify-center py-32 bg-white rounded-3xl border-2 border-dashed border-slate-200">
            <div className="w-24 h-24 rounded-3xl bg-indigo-50 flex items-center justify-center mb-6">
              <Building2 className="w-12 h-12 text-indigo-300" />
            </div>
            <p className="text-2xl font-bold text-slate-700 mb-2">Chưa có kênh nào</p>
            <p className="text-base text-slate-400 mb-10 text-center max-w-sm">
              {isLeader
                ? 'Thêm kênh mạng xã hội đầu tiên của team để bắt đầu quản lý.'
                : 'Team chưa có kênh nào được thêm vào hệ thống.'}
            </p>
            {isLeader && (
              <button onClick={openCreate}
                className="flex items-center gap-3 px-8 py-4 bg-indigo-600 hover:bg-indigo-700 text-white text-base font-bold rounded-2xl shadow-xl shadow-indigo-200 transition-all hover:-translate-y-0.5">
                <Plus className="w-5 h-5" /> Thêm kênh ngay
              </button>
            )}
          </motion.div>
        )}

        {/* Table */}
        {!loading && channels.length > 0 && (
          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-x-auto">

            {/* Column headers */}
            <div className={`grid min-w-[900px] px-7 py-4 border-b border-slate-100 bg-slate-50
              ${showActionsCol
                ? 'grid-cols-[2fr_1fr_1fr_1fr_88px]'
                : 'grid-cols-[2fr_1fr_1fr_1fr]'} gap-6`}>
              <span className="text-xs font-black text-slate-400 uppercase tracking-widest">Tên kênh</span>
              <span className="text-xs font-black text-slate-400 uppercase tracking-widest">Platform</span>
              <span className="text-xs font-black text-slate-400 uppercase tracking-widest">Owner / Team</span>

              {/* ── Cột Trạng thái — dropdown filter ── */}
              <div className="relative" ref={statusDropRef}>
                <button
                  onClick={() => setShowStatusDrop(v => !v)}
                  className={`flex items-center gap-1.5 text-xs font-black uppercase tracking-widest transition-colors
                    ${statusFilter !== 'all'
                      ? 'text-indigo-600'
                      : 'text-slate-400 hover:text-slate-600'}`}
                >
                  {statusFilter !== 'all' ? (
                    <>
                      <span className={`w-2 h-2 rounded-full ${STATUS_MAP[statusFilter]?.dot ?? 'bg-slate-400'}`} />
                      {STATUS_MAP[statusFilter]?.label ?? 'Trạng thái'}
                    </>
                  ) : 'Trạng thái'}
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showStatusDrop ? 'rotate-180' : ''}`} />
                </button>

                <AnimatePresence>
                  {showStatusDrop && (
                    <motion.div
                      initial={{ opacity: 0, y: -6, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -4, scale: 0.97 }}
                      transition={{ duration: 0.12 }}
                      className="absolute top-full left-0 mt-2 w-52 bg-white border border-slate-200 rounded-2xl shadow-xl shadow-slate-200/60 z-20 overflow-hidden py-1.5"
                    >
                      {STATUS_OPTIONS.map(opt => {
                        const info    = opt.value !== 'all' ? STATUS_MAP[opt.value] : null;
                        const active  = statusFilter === opt.value;
                        const count   = opt.value === 'all'
                          ? afterPlatform.length
                          : afterPlatform.filter(c => c.status?.toLowerCase() === opt.value).length;
                        return (
                          <button
                            key={opt.value}
                            onClick={() => { setStatusFilter(opt.value); setShowStatusDrop(false); }}
                            className={`w-full flex items-center justify-between gap-3 px-4 py-2.5 text-sm font-semibold transition-colors
                              ${active ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-50'}`}
                          >
                            <span className="flex items-center gap-2.5">
                              {info
                                ? <span className={`w-2 h-2 rounded-full flex-shrink-0 ${info.dot}`} />
                                : <span className="w-2 h-2 rounded-full bg-slate-300 flex-shrink-0" />}
                              {opt.label}
                            </span>
                            <span className={`text-xs px-2 py-0.5 rounded-full font-bold
                              ${active ? 'bg-indigo-100 text-indigo-600' : 'bg-slate-100 text-slate-400'}`}>
                              {count}
                            </span>
                          </button>
                        );
                      })}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
              {showActionsCol && <span className="text-xs font-black text-slate-400 uppercase tracking-widest text-right">Thao tác</span>}
            </div>

            {/* No results */}
            {filtered.length === 0 ? (
              <div className="min-w-[900px] py-24 flex flex-col items-center text-slate-400">
                <Search className="w-12 h-12 mb-4 opacity-25" />
                <p className="text-lg font-bold text-slate-500">Không tìm thấy kênh nào</p>
                <p className="text-sm mt-2 text-slate-400">Thử thay đổi bộ lọc hoặc từ khóa tìm kiếm</p>
                <button onClick={clearAllFilters}
                  className="mt-5 text-sm text-indigo-600 hover:text-indigo-800 font-bold flex items-center gap-1.5">
                  <X className="w-4 h-4" /> Xóa tất cả bộ lọc
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-50">
                {filtered.map((ch, idx) => {
                  const plat = getPlatform(ch.platform);
                  const stat = getStatus(ch.status);
                  return (
                    <motion.div key={ch.id}
                      initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                      transition={{ delay: idx * 0.02 }}
                      className={`grid min-w-[900px] px-7 py-5 items-center hover:bg-slate-50/80 transition-colors group
                        ${showActionsCol
                          ? 'grid-cols-[2fr_1fr_1fr_1fr_88px]'
                          : 'grid-cols-[2fr_1fr_1fr_1fr]'} gap-6`}>

                      {/* Name */}
                      <div className="flex items-center gap-4 min-w-0">
                        <div className={`w-12 h-12 rounded-2xl ${plat.pillBg} flex items-center justify-center flex-shrink-0`}>
                          <plat.icon className={`w-6 h-6 ${plat.iconColor}`} />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="text-base font-bold text-slate-800 truncate">{ch.name}</p>
                            {ch.link_channel && (
                              <a href={ch.link_channel} target="_blank" rel="noopener noreferrer"
                                className="flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity text-slate-300 hover:text-indigo-500">
                                <ExternalLink className="w-4 h-4" />
                              </a>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Platform badge */}
                      <div>
                        <span className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-bold ${plat.pillBg} ${plat.pillText}`}>
                          <plat.icon className="w-4 h-4" />
                          {plat.value !== 'all' ? plat.label : ch.platform ?? '—'}
                        </span>
                      </div>

                      {/* Owner */}
                      <div className="min-w-0">
                        {getChannelOwnerName(ch)
                          ? <p className="text-base font-medium text-slate-600 truncate">{getChannelOwnerName(ch)}</p>
                          : <p className="text-base text-slate-300">Chưa gán</p>}
                        {getChannelTeamName(ch) && (
                          <p className="text-xs text-slate-400 mt-1 truncate">{getChannelTeamName(ch)}</p>
                        )}
                      </div>

                      {/* Status badge */}
                      <div>
                        <span className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-bold ${stat.bg} ${stat.text}`}>
                          <span className={`w-2 h-2 rounded-full ${stat.dot}`} />
                          {stat.label}
                        </span>
                      </div>

                      {/* Actions */}
                      {showActionsCol && (
                        <div className="flex items-center justify-end gap-1">
                          {canManageChannel(ch) && (
                            <>
                              <button onClick={() => openEdit(ch)}
                                className="p-2.5 rounded-xl text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition-all"
                                title="Sửa kênh">
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button onClick={() => setDeleteTarget(ch)}
                                className="p-2.5 rounded-xl text-slate-400 hover:text-red-500 hover:bg-red-50 transition-all"
                                title="Xóa kênh">
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </motion.div>
                  );
                })}
              </div>
            )}

            {/* Table footer */}
            <div className="min-w-[900px] px-7 py-4 border-t border-slate-100 bg-slate-50/80 flex items-center justify-between">
              <p className="text-sm text-slate-400 font-medium">
                {filtered.length < channels.length
                  ? <>Đang lọc <span className="font-bold text-slate-600">{filtered.length}</span> / {channels.length} kênh</>
                  : <>{channels.length} kênh · Team <span className="font-semibold text-slate-600">{userTeam ?? 'tất cả'}</span></>
                }
              </p>
              {hasFilter && (
                <button onClick={clearAllFilters}
                  className="text-sm text-indigo-600 hover:text-indigo-800 font-bold flex items-center gap-1.5">
                  <SlidersHorizontal className="w-4 h-4" /> Xóa bộ lọc
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ─── CREATE / EDIT MODAL ─── */}
      <AnimatePresence>
        {showModal && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-50 p-4"
            onClick={closeModal}>
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 12 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 4 }}
              onClick={e => e.stopPropagation()}
              className="bg-white rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[92vh]">

              <div className="px-8 py-6 border-b border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-indigo-600 flex items-center justify-center shadow-lg shadow-indigo-200">
                    {editTarget ? <Pencil className="w-5 h-5 text-white" /> : <Plus className="w-6 h-6 text-white" />}
                  </div>
                  <div>
                    <h2 className="text-xl font-bold text-slate-900">{editTarget ? 'Sửa kênh' : 'Thêm kênh mới'}</h2>
                    <p className="text-sm text-slate-400 mt-0.5">
                      {editTarget
                        ? editTarget.name
                        : canAssignOnCreate
                          ? 'Chọn team và người cầm kênh'
                          : 'Kênh sẽ tự động gán vào team của bạn'}
                    </p>
                  </div>
                </div>
                <button onClick={closeModal}
                  className="w-9 h-9 rounded-full border-2 border-slate-200 flex items-center justify-center text-slate-400 hover:text-slate-700 hover:border-slate-300 transition-all">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-8 overflow-y-auto space-y-5">
                <div>
                  <label className={labelCls}>Tên kênh <span className="text-red-400 font-normal">*</span></label>
                  <input autoFocus value={form.name}
                    onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                    onKeyDown={e => e.key === 'Enter' && handleSave()}
                    placeholder="Ví dụ: Fanpage VCB chính thức"
                    className={inputCls} />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className={labelCls}>Platform</label>
                    <div className="relative">
                      <select value={form.platform}
                        onChange={e => setForm(f => ({ ...f, platform: e.target.value }))}
                        className={`${inputCls} appearance-none pr-10 cursor-pointer`}>
                        {PLATFORMS.filter(p => p.value !== 'all').map(p => (
                          <option key={p.value} value={p.value}>{p.label}</option>
                        ))}
                      </select>
                      <ChevronDown className="w-4 h-4 text-slate-400 absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>
                  <div>
                    <label className={labelCls}>Trạng thái</label>
                    <div className="relative">
                      <select value={form.status}
                        onChange={e => setForm(f => ({ ...f, status: e.target.value }))}
                        className={`${inputCls} appearance-none pr-10 cursor-pointer`}>
                        {Object.entries(STATUS_MAP).map(([v, s]) => (
                          <option key={v} value={v}>{s.label}</option>
                        ))}
                      </select>
                      <ChevronDown className="w-4 h-4 text-slate-400 absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>
                </div>

                <div>
                  <label className={labelCls}>Link kênh</label>
                  <div className="relative">
                    <LinkIcon className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
                    <input value={form.link_channel}
                      onChange={e => setForm(f => ({ ...f, link_channel: e.target.value }))}
                      placeholder="https://..."
                      className={`${inputCls} pl-11`} />
                  </div>
                </div>

                {canAssignOnCreate && (
                  <>
                    <div>
                      <label htmlFor="create-channel-team" className={labelCls}>
                        Team <span className="text-red-400 font-normal">*</span>
                      </label>
                      <div className="relative">
                        <select id="create-channel-team" value={form.team_id}
                          onChange={e => setForm(f => ({ ...f, team_id: e.target.value, owner_id: '' }))}
                          className={`${inputCls} appearance-none pr-10 cursor-pointer`}>
                          <option value="">-- Chọn team --</option>
                          {assignTeams.map(t => (
                            <option key={t.id} value={t.id}>{t.name}</option>
                          ))}
                        </select>
                        <ChevronDown className="w-4 h-4 text-slate-400 absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="create-channel-owner" className={labelCls}>
                        Người cầm kênh <span className="text-red-400 font-normal">*</span>
                      </label>
                      <div className="relative">
                        <Users className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                        <select id="create-channel-owner" value={form.owner_id}
                          disabled={!form.team_id || createOwnerOptions.length === 0}
                          aria-describedby="create-channel-owner-hint"
                          onChange={e => setForm(f => ({ ...f, owner_id: e.target.value }))}
                          className={`${inputCls} appearance-none pl-11 pr-10 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed`}>
                          <option value="">-- Chọn người cầm kênh --</option>
                          {createOwnerOptions.map(m => (
                            <option key={m.id} value={m.id}>
                              {m.full_name}{m.email ? ` (${m.email})` : ''}
                            </option>
                          ))}
                        </select>
                        <ChevronDown className="w-4 h-4 text-slate-400 absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                      </div>
                      <p id="create-channel-owner-hint"
                        className={`text-xs mt-1.5 ${form.team_id && createOwnerOptions.length === 0 ? 'text-orange-600' : 'text-slate-400'}`}>
                        {!form.team_id
                          ? 'Chọn team trước để hiện danh sách thành viên'
                          : createOwnerOptions.length === 0
                            ? 'Team này chưa có thành viên đang hoạt động'
                            : `${createOwnerOptions.length} thành viên trong team`}
                      </p>
                    </div>
                  </>
                )}

                {editTarget && (
                  <div>
                    <label className={labelCls}>Chủ kênh (Owner)</label>
                    <div className="relative">
                      <select value={form.owner_id}
                        onChange={e => setForm(f => ({ ...f, owner_id: e.target.value }))}
                        className={`${inputCls} appearance-none pr-10 cursor-pointer`}>
                        <option value="">-- Không đổi --</option>
                        {ownerOptions.map(m => (
                          <option key={m.id} value={m.id}>
                            {m.full_name}{m.email ? ` (${m.email})` : ''}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="w-4 h-4 text-slate-400 absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>
                )}
              </div>

              <div className="px-8 pb-8 pt-2 flex gap-4">
                <button onClick={closeModal} disabled={saving}
                  className="flex-1 py-4 border-2 border-slate-200 text-slate-600 text-base font-bold rounded-2xl hover:bg-slate-50 transition-colors">
                  Hủy
                </button>
                <button onClick={handleSave} disabled={saving || !form.name.trim() || missingAssignment}
                  className="flex-[2] py-4 bg-indigo-600 hover:bg-indigo-700 text-white text-base font-bold rounded-2xl transition-all shadow-lg shadow-indigo-200 disabled:opacity-40 flex items-center justify-center gap-2.5">
                  {saving && <Loader2 className="w-5 h-5 animate-spin" />}
                  {saving ? 'Đang lưu...' : editTarget ? 'Lưu thay đổi' : 'Thêm kênh'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ─── DELETE MODAL ─── */}
      <AnimatePresence>
        {deleteTarget && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-50 p-4"
            onClick={() => !deleting && setDeleteTarget(null)}>
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }} onClick={e => e.stopPropagation()}
              className="bg-white rounded-3xl shadow-2xl w-full max-w-sm p-9 text-center">
              <div className="w-20 h-20 rounded-3xl bg-red-50 flex items-center justify-center mx-auto mb-6">
                <Trash2 className="w-10 h-10 text-red-400" />
              </div>
              <h3 className="text-2xl font-bold text-slate-800 mb-2">Xóa kênh này?</h3>
              <p className="text-base text-slate-500 mb-1">
                Bạn sắp xóa kênh <span className="font-bold text-slate-800">"{deleteTarget.name}"</span>.
              </p>
              <p className="text-sm text-slate-400 mb-9">Hành động này không thể hoàn tác.</p>
              <div className="flex gap-3">
                <button onClick={() => setDeleteTarget(null)} disabled={deleting}
                  className="flex-1 py-4 border-2 border-slate-200 text-slate-600 text-base font-bold rounded-2xl hover:bg-slate-50 transition-colors">
                  Hủy
                </button>
                <button onClick={handleDelete} disabled={deleting}
                  className="flex-[2] py-4 bg-red-500 hover:bg-red-600 text-white text-base font-bold rounded-2xl transition-all shadow-lg shadow-red-100 flex items-center justify-center gap-2">
                  {deleting ? <Loader2 className="w-5 h-5 animate-spin" /> : <Trash2 className="w-5 h-5" />}
                  {deleting ? 'Đang xóa...' : 'Xóa kênh'}
                </button>
              </div>

            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ─── META IMPORT MODAL ─── */}

      <AnimatePresence>
        {showMetaModal && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-50 p-4"
            onClick={() => !importingMeta && setShowMetaModal(false)}>
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }} onClick={e => e.stopPropagation()}
              className="bg-white rounded-3xl shadow-2xl w-full max-w-xl p-6 sm:p-8 flex flex-col max-h-[85vh]">
              <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold text-slate-900">Nhập kênh từ Meta OAuth</h3>
                    <p className="text-xs text-slate-500">Chọn các Fanpage hoặc Instagram đã kết nối để đưa vào danh sách Kênh Đội Nhóm</p>
                  </div>
                </div>
                <button onClick={() => setShowMetaModal(false)} className="p-2 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto py-4 space-y-2.5">
                {loadingMeta ? (
                  <div className="flex flex-col items-center justify-center py-12 text-slate-400">
                    <Loader2 className="w-8 h-8 animate-spin mb-2 text-blue-600" />
                    <p className="text-sm font-semibold">Đang tải danh sách kênh Meta...</p>
                  </div>
                ) : metaAccounts.length === 0 ? (
                  <div className="text-center py-12 text-slate-500">
                    <p className="font-semibold">Chưa tìm thấy tài khoản Meta nào đã kết nối.</p>
                    <p className="text-xs text-slate-400 mt-1">Vui lòng vào trang Kênh Social để kết nối Facebook/Instagram trước.</p>
                  </div>
                ) : (
                  metaAccounts.map(a => {
                    const isSelected = selectedMetaIds.includes(a.id);
                    return (
                      <div
                        key={a.id}
                        onClick={() => toggleSelectMeta(a.id)}
                        className={`flex items-center gap-3 p-3.5 rounded-2xl border-2 cursor-pointer transition-all ${
                          isSelected ? 'border-blue-500 bg-blue-50/50 shadow-sm' : 'border-slate-200 hover:border-slate-300 bg-white'
                        }`}
                      >
                        <div className="w-10 h-10 rounded-full bg-slate-100 overflow-hidden flex-shrink-0 flex items-center justify-center font-bold text-slate-600">
                          {a.avatar_url ? (
                            <img src={a.avatar_url} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                          ) : (
                            a.name?.charAt(0) || 'M'
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-bold text-slate-900 truncate">{a.name}</p>
                          <p className="text-xs text-blue-600 font-semibold">{a.platform} {a.username ? `· @${a.username}` : ''}</p>
                        </div>
                        <div className={`w-5 h-5 rounded-lg border-2 flex items-center justify-center ${
                          isSelected ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-300 bg-white'
                        }`}>
                          {isSelected && <span className="text-xs font-bold">✓</span>}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="flex items-center justify-between pt-4 border-t border-slate-100">
                <p className="text-xs font-semibold text-slate-500">
                  Đã chọn <span className="text-blue-600 font-bold">{selectedMetaIds.length}</span> kênh
                </p>
                <div className="flex gap-2">
                  <button
                    onClick={() => setShowMetaModal(false)}
                    disabled={importingMeta}
                    className="px-4 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
                  >
                    Đóng
                  </button>
                  <button
                    onClick={handleImportMetaSubmit}
                    disabled={importingMeta || selectedMetaIds.length === 0}
                    className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-bold rounded-xl transition-all shadow-md shadow-blue-200 flex items-center gap-2"
                  >
                    {importingMeta ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                    {importingMeta ? 'Đang nhập...' : 'Nhập kênh đã chọn'}
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Sapo TikTok Sync Modal */}
      <SapoTiktokSyncModal
        isOpen={showSapoTiktokModal}
        onClose={() => setShowSapoTiktokModal(false)}
        onSuccess={fetchChannels}
      />
    </div>
  );
}
