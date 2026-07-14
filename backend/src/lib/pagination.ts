export interface PageParams {
  page: number;
  pageSize: number;
  skip: number;
  take: number;
}

/** Enforces bounded page sizes (NFR performance / A28). */
export function parsePagination(query: Record<string, unknown>, defaultSize = 20, maxSize = 100): PageParams {
  const page = Math.max(1, parseInt(String(query.page ?? '1'), 10) || 1);
  const rawSize = parseInt(String(query.pageSize ?? String(defaultSize)), 10) || defaultSize;
  const pageSize = Math.min(Math.max(1, rawSize), maxSize);
  return { page, pageSize, skip: (page - 1) * pageSize, take: pageSize };
}

export function paginated<T>(data: T[], total: number, p: PageParams) {
  return {
    data,
    pagination: {
      page: p.page,
      pageSize: p.pageSize,
      total,
      totalPages: Math.ceil(total / p.pageSize),
    },
  };
}
