import React from 'react';
import { ChevronDown, ChevronLeft, Users, UserCheck, Calendar, Award, ShieldCheck } from 'lucide-react';
import StatusBadge from '../common/StatusBadge.jsx';

export function NetworkNode({
  node,
  depth = 0,
  expandedIds,
  selectedId,
  onToggleExpand,
  onSelect,
}) {
  const hasChildren = Array.isArray(node.children) && node.children.length > 0;
  const isExpanded = expandedIds.has(node.id);
  const isSelected = selectedId === node.id;

  return (
    <div className="select-none">
      <div
        className={`flex items-center gap-2.5 p-3 rounded-xl border transition-all duration-150 ${
          isSelected
            ? 'bg-[#3867E8]/[0.06] border-[#3867E8] shadow-[0_4px_14px_-6px_rgba(56,103,232,0.32)]'
            : 'bg-white border-[#E3E8F0] hover:border-[#CBD5E1] hover:shadow-2xs'
        }`}
      >
        {hasChildren ? (
          <button
            type="button"
            onClick={() => onToggleExpand(node.id)}
            aria-expanded={isExpanded}
            aria-label={isExpanded ? `بستن زیرمجموعه ${node.fullName}` : `باز کردن زیرمجموعه ${node.fullName}`}
            className="w-7 h-7 rounded-md bg-[#F5F7FB] hover:bg-[#E3E8F0]/70 text-[#152238] flex items-center justify-center shrink-0 transition-colors"
          >
            {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        ) : (
          <span className="w-7 h-7 flex items-center justify-center shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-[#CBD5E1]" />
          </span>
        )}

        <button
          type="button"
          onClick={() => onSelect(node)}
          className="flex-1 min-w-0 text-start flex flex-wrap items-center justify-between gap-2"
        >
          <div className="min-w-0 flex items-center gap-3">
            <span
              className={`w-9 h-9 rounded-xl flex items-center justify-center text-xs font-bold shrink-0 ${
                depth === 0
                  ? 'bg-gradient-to-br from-[#152238] to-[#27406b] text-white shadow-sm'
                  : depth === 1
                  ? 'bg-[#19A995]/15 text-[#0F7668] ring-1 ring-[#19A995]/20'
                  : 'bg-[#F5F7FB] text-[#152238] border border-[#E3E8F0]'
              }`}
            >
              {(node.fullName || 'ع').slice(0, 1)}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-semibold text-[#182230] truncate">
                  {node.fullName}
                </span>
                <span className="text-xs text-[#64748B] font-numeric" dir="ltr">
                  {node.memberCode}
                </span>
              </div>
              <div className="text-xs text-[#64748B] mt-0.5 flex items-center gap-1.5 flex-wrap">
                <span>{node.rank}</span>
                <span aria-hidden="true">·</span>
                <span>سطح {node.level}</span>
                {hasChildren && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#19A995] font-medium">
                      {node.children.length} معرفی مستقیم
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <StatusBadge status={node.status} />
        </button>
      </div>

      {hasChildren && isExpanded && (
        <div className="mt-2 ms-5 sm:ms-7 ps-3.5 border-s border-[#E3E8F0] space-y-2">
          {node.children.map((child) => (
            <NetworkNode
              key={child.id}
              node={child}
              depth={depth + 1}
              expandedIds={expandedIds}
              selectedId={selectedId}
              onToggleExpand={onToggleExpand}
              onSelect={onSelect}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function NetworkTree({ rootNode, expandedIds, selectedId, onToggleExpand, onSelect }) {
  if (!rootNode) return null;
  return (
    <div className="space-y-2">
      <NetworkNode
        node={rootNode}
        depth={0}
        expandedIds={expandedIds}
        selectedId={selectedId}
        onToggleExpand={onToggleExpand}
        onSelect={onSelect}
      />
    </div>
  );
}

export function MemberSummaryCard({ member, onSelectDirect }) {
  if (!member) {
    return (
      <div className="bg-white border border-[#E3E8F0] rounded-xl p-6 text-center">
        <p className="text-sm text-[#64748B]">برای مشاهده جزئیات مجاز، یک عضو را از درخت شبکه انتخاب کنید.</p>
      </div>
    );
  }

  return (
    <div className="surface-card overflow-hidden">
      <div className="relative overflow-hidden p-5 bg-gradient-to-l from-[#172640] to-[#122038] text-white flex items-start justify-between gap-3">
        <div aria-hidden="true" className="pointer-events-none absolute -top-10 -start-10 w-32 h-32 rounded-full bg-[#3867E8]/25 blur-2xl" />
        <div className="relative z-10 flex items-center gap-3 min-w-0">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[#3867E8] to-[#19A995] text-white font-bold text-base flex items-center justify-center shrink-0 shadow-md">
            {(member.fullName || 'ع').slice(0, 1)}
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-bold text-white truncate">{member.fullName}</h3>
            <p className="text-xs text-[#B7C6DC] font-numeric mt-0.5" dir="ltr">
              {member.username ? `@${member.username} · ` : ''}{member.memberCode}
            </p>
          </div>
        </div>
        <div className="relative z-10">
          <StatusBadge status={member.status} />
        </div>
      </div>

      <div className="p-5 space-y-3 text-sm">
        <div className="flex items-center justify-between py-2 border-b border-[#E3E8F0]">
          <span className="text-[#64748B] flex items-center gap-2">
            <Award className="w-4 h-4 text-[#19A995]" />
            رتبه فعلی
          </span>
          <span className="font-medium text-[#182230]">{member.rank}</span>
        </div>

        <div className="flex items-center justify-between py-2 border-b border-[#E3E8F0]">
          <span className="text-[#64748B] flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-[#3867E8]" />
            حامی مستقیم (Sponsor)
          </span>
          <span className="font-medium text-[#182230]">{member.sponsorName}</span>
        </div>

        <div className="flex items-center justify-between py-2 border-b border-[#E3E8F0]">
          <span className="text-[#64748B] flex items-center gap-2">
            <Users className="w-4 h-4 text-[#64748B]" />
            سطح در شبکه شما
          </span>
          <span className="font-medium text-[#182230] font-numeric">سطح {member.level}</span>
        </div>

        <div className="flex items-center justify-between py-2 border-b border-[#E3E8F0]">
          <span className="text-[#64748B] flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#64748B]" />
            تاریخ عضویت
          </span>
          <span className="font-medium text-[#182230] font-numeric">{member.joinDate}</span>
        </div>

        {/* Direct Referrals of selected member */}
        <div className="pt-2">
          <h4 className="text-xs font-semibold text-[#64748B] mb-2.5">
            معرفی‌های مستقیم این عضو ({member.children?.length || 0} نفر)
          </h4>
          {member.children && member.children.length > 0 ? (
            <div className="space-y-1.5">
              {member.children.map((direct) => (
                <button
                  key={direct.id}
                  type="button"
                  onClick={() => onSelectDirect(direct)}
                  className="w-full text-start px-3 py-2 rounded-lg bg-[#F5F7FB] hover:bg-[#3867E8]/8 border border-[#E3E8F0] flex items-center justify-between gap-2 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#182230] truncate">{direct.fullName}</p>
                    <p className="text-[11px] text-[#64748B]">{direct.rank}</p>
                  </div>
                  <StatusBadge status={direct.status} />
                </button>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[#64748B] bg-[#F5F7FB] rounded-lg p-3 border border-[#E3E8F0]">
              این عضو در حال حاضر معرفی مستقیمی ثبت نکرده است.
            </p>
          )}
        </div>

        <div className="pt-2">
          <div className="flex items-start gap-2 p-3 rounded-lg bg-[#F5F7FB] border border-[#E3E8F0] text-xs text-[#64748B] leading-relaxed">
            <ShieldCheck className="w-4 h-4 text-[#19A995] shrink-0 mt-0.5" />
            <span>
              مطابق سیاست حفظ حریم خصوصی پیوند، صرفاً اطلاعات سازمانی مجاز اعضای زیرمجموعه نمایش داده می‌شود و اطلاعات تماس یا مالی خصوصی آن‌ها محرمانه است.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
