import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Network,
  Users,
  Layers,
  UserCheck,
  ChevronsUpDown,
  Minimize2,
  RefreshCw,
} from 'lucide-react';
import PageHeader from '../../components/layout/PageHeader.jsx';
import StatCard from '../../components/common/StatCard.jsx';
import { SearchInput } from '../../components/forms/FormControls.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/common/FeedbackStates.jsx';
import { NetworkTree, MemberSummaryCard } from '../../components/network/NetworkTreeView.jsx';
import { networkApiService } from '../../services/networkApiService.js';
import { countNetworkSubtree, searchNetworkTree } from '../../utils/orderMath.js';

function collectAllNodeIds(node, acc = new Set()) {
  if (!node) return acc;
  acc.add(node.id);
  (node.children || []).forEach((child) => collectAllNodeIds(child, acc));
  return acc;
}

export default function NetworkPage() {
  const [fullTree, setFullTree] = useState(null);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [selectedMember, setSelectedMember] = useState(null);
  const [expandedIds, setExpandedIds] = useState(() => new Set());

  const loadNetwork = useCallback(async () => {
    setLoading(true);
    setError('');
    const result = await networkApiService.getTree();
    if (!result.ok) {
      setError(result.message || 'خطا در دریافت اطلاعات شبکه.');
      setLoading(false);
      return;
    }

    setFullTree(result.tree);
    setSummary(result.summary);
    setSelectedMember((prev) => {
      if (!result.tree) return null;
      if (!prev) return result.tree;
      const findNode = (node) => {
        if (!node) return null;
        if (node.id === prev.id) return node;
        for (const child of node.children || []) {
          const found = findNode(child);
          if (found) return found;
        }
        return null;
      };
      return findNode(result.tree) || result.tree;
    });
    setExpandedIds(() => {
      const initial = new Set();
      if (result.tree) {
        initial.add(result.tree.id);
        (result.tree.children || []).forEach((c) => initial.add(c.id));
      }
      return initial;
    });
    setLoading(false);
  }, []);

  useEffect(() => {
    loadNetwork();
  }, [loadNetwork]);

  const fallbackStats = useMemo(() => countNetworkSubtree(fullTree), [fullTree]);
  const stats = useMemo(
    () => ({
      directCount: summary?.directCount ?? fullTree?.children?.length ?? 0,
      totalMembers: summary?.totalMembers ?? fallbackStats.totalMembers,
      activeMembers: summary?.activeMembers ?? fallbackStats.activeMembers,
      maxDepth: summary?.maxDepth ?? fallbackStats.maxDepth,
    }),
    [summary, fullTree, fallbackStats]
  );

  const displayedTree = useMemo(() => searchNetworkTree(fullTree, search), [fullTree, search]);

  const effectiveExpanded = useMemo(() => {
    if (search.trim() && displayedTree) {
      return collectAllNodeIds(displayedTree);
    }
    return expandedIds;
  }, [search, displayedTree, expandedIds]);

  const handleToggleExpand = (nodeId) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(nodeId)) {
        next.delete(nodeId);
      } else {
        next.add(nodeId);
      }
      return next;
    });
  };

  const handleExpandAll = () => {
    if (!fullTree) return;
    setExpandedIds(collectAllNodeIds(fullTree));
  };

  const handleCollapseToDirect = () => {
    if (!fullTree) return;
    setExpandedIds(new Set([fullTree.id]));
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="شبکه فروش من"
        subtitle="ساختار درختی اعضای زیرمجموعه، روابط حامی مستقیم (Sponsor) و وضعیت فعالیت هر سطح."
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={loadNetwork}
              disabled={loading}
              className="h-9.5 px-3.5 rounded-xl bg-white border border-[#E3E8F0] hover:bg-[#F5F7FB] hover:border-[#CBD5E1] text-xs font-semibold text-[#152238] inline-flex items-center gap-1.5 transition-all disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#3867E8] ${loading ? 'animate-spin' : ''}`} />
              <span>بروزرسانی</span>
            </button>
            <button
              type="button"
              onClick={handleExpandAll}
              disabled={!fullTree}
              className="h-9.5 px-3.5 rounded-xl bg-white border border-[#E3E8F0] hover:bg-[#F5F7FB] hover:border-[#CBD5E1] text-xs font-semibold text-[#152238] inline-flex items-center gap-1.5 transition-all disabled:opacity-50"
            >
              <ChevronsUpDown className="w-3.5 h-3.5 text-[#3867E8]" />
              <span>باز کردن همه سطوح</span>
            </button>
            <button
              type="button"
              onClick={handleCollapseToDirect}
              disabled={!fullTree}
              className="h-9.5 px-3.5 rounded-xl bg-white border border-[#E3E8F0] hover:bg-[#F5F7FB] hover:border-[#CBD5E1] text-xs font-semibold text-[#152238] inline-flex items-center gap-1.5 transition-all disabled:opacity-50"
            >
              <Minimize2 className="w-3.5 h-3.5 text-[#64748B]" />
              <span>فقط سطح اول</span>
            </button>
          </div>
        }
      />

      {loading && !fullTree ? (
        <LoadingState rows={6} />
      ) : error && !fullTree ? (
        <ErrorState
          title="امکان دریافت اطلاعات شبکه وجود ندارد"
          description={error}
          onRetry={loadNetwork}
        />
      ) : (
        <>
          {/* Network KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              label="معرفی‌های مستقیم (سطح ۱)"
              value={<span className="font-numeric">{stats.directCount} نفر</span>}
              subtext="اعضایی که مستقیماً با کد معرف شما پیوسته‌اند"
              icon={UserCheck}
              accent="teal"
            />
            <StatCard
              label="کل اعضای شبکه زیرمجموعه"
              value={<span className="font-numeric">{stats.totalMembers} نفر</span>}
              subtext="مجموع اعضای تمام سطوح زیرمجموعه"
              icon={Users}
              accent="royal"
            />
            <StatCard
              label="اعضای فعال شبکه"
              value={<span className="font-numeric text-[#159B76]">{stats.activeMembers} نفر</span>}
              subtext={`${stats.totalMembers > 0 ? Math.round((stats.activeMembers / stats.totalMembers) * 100) : 0}٪ نرخ فعالیت شبکه`}
              icon={Network}
              accent="success"
            />
            <StatCard
              label="عمق فعلی شبکه"
              value={<span className="font-numeric">{stats.maxDepth} سطح</span>}
              subtext="حداکثر سطح ثبت‌شده در شاخه‌های شما"
              icon={Layers}
              accent="navy"
            />
          </div>

          {/* Tree + Detail Grid */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            <div className="xl:col-span-8 surface-card p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E3E8F0]">
                <div>
                  <h2 className="text-sm font-semibold text-[#182230]">درخت تعاملی شبکه زیرمجموعه</h2>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    برای باز یا بسته کردن هر شاخه روی فلش کنار نام عضو و برای مشاهده جزئیات مجاز روی کارت عضو کلیک کنید.
                  </p>
                </div>
                <SearchInput
                  value={search}
                  onChange={setSearch}
                  placeholder="جستجوی نام، کد معرف یا رتبه..."
                  ariaLabel="جستجوی عضو در شبکه"
                  className="w-full sm:w-64"
                />
              </div>

              {displayedTree ? (
                <NetworkTree
                  rootNode={displayedTree}
                  expandedIds={effectiveExpanded}
                  selectedId={selectedMember?.id}
                  onToggleExpand={handleToggleExpand}
                  onSelect={setSelectedMember}
                />
              ) : (
                <EmptyState
                  title="عضوی با این مشخصات در شبکه شما یافت نشد"
                  description="عبارت جستجو را اصلاح کنید تا ساختار درختی شبکه دوباره نمایش داده شود."
                  action={
                    <button
                      type="button"
                      onClick={() => setSearch('')}
                      className="h-9 px-4 rounded-lg bg-[#3867E8] text-white text-xs font-medium"
                    >
                      پاک کردن جستجو
                    </button>
                  }
                />
              )}
            </div>

            <div className="xl:col-span-4 xl:sticky xl:top-20">
              <MemberSummaryCard
                member={selectedMember}
                onSelectDirect={(direct) => {
                  setSelectedMember(direct);
                  setExpandedIds((prev) => {
                    const next = new Set(prev);
                    if (selectedMember?.id) next.add(selectedMember.id);
                    next.add(direct.id);
                    return next;
                  });
                }}
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
