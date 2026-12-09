import React from 'react';
import { ArrowUpDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { EmptyState, LoadingState } from '../common/FeedbackStates.jsx';

export function Pagination({ currentPage, totalPages, totalItems, pageSize, onPageChange }) {
  if (totalItems <= pageSize && totalPages <= 1) return null;

  const start = totalItems === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const end = Math.min(totalItems, currentPage * pageSize);

  return (
    <div className="px-5 py-3.5 border-t border-[#E3E8F0] bg-white flex flex-col sm:flex-row items-center justify-between gap-3">
      <p className="text-xs text-[#64748B]">
        نمایش <span className="font-numeric font-medium text-[#182230]">{start}</span> تا{' '}
        <span className="font-numeric font-medium text-[#182230]">{end}</span> از{' '}
        <span className="font-numeric font-medium text-[#182230]">{totalItems}</span> مورد
      </p>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={currentPage <= 1}
          onClick={() => onPageChange(currentPage - 1)}
          aria-label="صفحه قبلی"
          className="h-8 px-2.5 rounded-md border border-[#E3E8F0] text-xs font-medium text-[#182230] hover:bg-[#F5F7FB] disabled:opacity-45 disabled:cursor-not-allowed inline-flex items-center gap-1"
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
              className={`w-8 h-8 rounded-md text-xs font-numeric font-medium transition-colors ${
                active
                  ? 'bg-[#3867E8] text-white'
                  : 'border border-[#E3E8F0] text-[#182230] hover:bg-[#F5F7FB]'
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
          className="h-8 px-2.5 rounded-md border border-[#E3E8F0] text-xs font-medium text-[#182230] hover:bg-[#F5F7FB] disabled:opacity-45 disabled:cursor-not-allowed inline-flex items-center gap-1"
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
    <div className="bg-white border border-[#E3E8F0] rounded-xl overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-start border-collapse">
          <thead>
            <tr className="bg-[#F5F7FB] border-b border-[#E3E8F0]">
              {columns.map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  className={`px-4 py-3 text-xs font-semibold text-[#64748B] whitespace-nowrap ${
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
          <tbody className="divide-y divide-[#E3E8F0]">
            {data.map((row) => (
              <tr
                key={typeof rowKey === 'function' ? rowKey(row) : row[rowKey]}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={`transition-colors ${
                  onRowClick ? 'hover:bg-[#F5F7FB]/80 cursor-pointer' : 'hover:bg-[#F5F7FB]/50'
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
