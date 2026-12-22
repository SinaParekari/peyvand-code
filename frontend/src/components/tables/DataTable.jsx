import React from 'react';
import { ArrowUpDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { EmptyState, LoadingState } from '../common/FeedbackStates.jsx';

export function Pagination({ currentPage, totalPages, totalItems, pageSize, onPageChange }) {
  if (totalItems <= pageSize && totalPages <= 1) return null;

  const start = totalItems === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const end = Math.min(totalItems, currentPage * pageSize);

  return (
    <div className="px-5 py-3.5 border-t border-[#E3E8F0] bg-[#FAFBFD] flex flex-col sm:flex-row items-center justify-between gap-3">
      <p className="text-xs text-[#64748B]">
        نمایش <span className="font-numeric font-semibold text-[#152238]">{start}</span> تا{' '}
        <span className="font-numeric font-semibold text-[#152238]">{end}</span> از{' '}
        <span className="font-numeric font-semibold text-[#152238]">{totalItems}</span> مورد
      </p>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={currentPage <= 1}
          onClick={() => onPageChange(currentPage - 1)}
          aria-label="صفحه قبلی"
          className="h-8 px-3 rounded-lg bg-white border border-[#E3E8F0] text-xs font-medium text-[#182230] hover:bg-[#F5F7FB] hover:border-[#CBD5E1] disabled:opacity-45 disabled:cursor-not-allowed inline-flex items-center gap-1 transition-colors"
        >
          <ChevronRight className="w-3.5 h-3.5" />
          <span>قبلی</span>
        </button>

        {Array.from({ length: totalPages }).map((_, idx) => {
          const page = idx + 1;
          const active = page === currentPage;
          return (
            <button
              key={page}
              type="button"
              onClick={() => onPageChange(page)}
              className={`w-8 h-8 rounded-lg text-xs font-numeric font-semibold transition-all ${
                active
                  ? 'bg-[#3867E8] text-white shadow-[0_4px_12px_-4px_rgba(56,103,232,0.65)]'
                  : 'bg-white border border-[#E3E8F0] text-[#182230] hover:bg-[#F5F7FB] hover:border-[#CBD5E1]'
              }`}
            >
              {page}
            </button>
          );
        })}

        <button
          type="button"
          disabled={currentPage >= totalPages}
          onClick={() => onPageChange(currentPage + 1)}
          aria-label="صفحه بعدی"
          className="h-8 px-3 rounded-lg bg-white border border-[#E3E8F0] text-xs font-medium text-[#182230] hover:bg-[#F5F7FB] hover:border-[#CBD5E1] disabled:opacity-45 disabled:cursor-not-allowed inline-flex items-center gap-1 transition-colors"
        >
          <span>بعدی</span>
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

export default function DataTable({
  columns = [],
  data = [],
  rowKey = 'id',
  loading = false,
  emptyTitle = 'موردی یافت نشد',
  emptyDescription = 'با معیارهای فیلتر یا جستجوی فعلی رکوردی وجود ندارد.',
  emptyAction = null,
  sortField = null,
  sortDirection = 'desc',
  onSort = null,
  onRowClick = null,
  pagination = null,
}) {
  if (loading) {
    return <LoadingState rows={5} />;
  }

  if (!data || data.length === 0) {
    return (
      <EmptyState
        title={emptyTitle}
        description={emptyDescription}
        action={emptyAction}
      />
    );
  }

  return (
    <div className="surface-card overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-start border-collapse">
          <thead>
            <tr className="bg-[#F6F8FC] border-b border-[#E3E8F0]">
              {columns.map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  className={`px-4 py-3.5 text-[11px] font-semibold text-[#5A6C86] tracking-wide whitespace-nowrap ${
                    col.align === 'end' ? 'text-end' : 'text-start'
                  }`}
                >
                  {col.sortable && onSort ? (
                    <button
                      type="button"
                      onClick={() => onSort(col.key)}
                      className="inline-flex items-center gap-1.5 hover:text-[#182230] transition-colors"
                    >
                      <span>{col.label}</span>
                      <ArrowUpDown
                        className={`w-3.5 h-3.5 ${
                          sortField === col.key ? 'text-[#3867E8]' : 'text-[#94A3B8]'
                        }`}
                      />
                      {sortField === col.key && (
                        <span className="sr-only">
                          {sortDirection === 'asc' ? 'صعودی' : 'نزولی'}
                        </span>
                      )}
                    </button>
                  ) : (
                    col.label
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E3E8F0]/75">
            {data.map((row) => (
              <tr
                key={typeof rowKey === 'function' ? rowKey(row) : row[rowKey]}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={`transition-colors duration-150 ${
                  onRowClick
                    ? 'hover:bg-[#3867E8]/[0.04] cursor-pointer'
                    : 'hover:bg-[#F8FAFC]'
                }`}
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={`px-4 py-3.5 text-sm text-[#182230] whitespace-nowrap ${
                      col.align === 'end' ? 'text-end' : 'text-start'
                    }`}
                  >
                    {col.render ? col.render(row) : row[col.key]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pagination && <Pagination {...pagination} />}
    </div>
  );
}
