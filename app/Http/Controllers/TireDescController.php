<?php

namespace App\Http\Controllers;

use App\Models\TableTireDesc;
use Illuminate\Database\Query\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class TireDescController extends Controller
{
    /** Seluruh kolom valid untuk sorting, filter ala Excel, dan export */
    private const ALLOWED_COLUMNS = [
        'code',
        'status',
        'machine',
        'type_machine',
        'size',
        'pattern',
        'load_index',
        'e_reg',
        'approval_number',
        'mold_number',
        'type_status',
        'size_status',
        'type_drum',
        'pic_spec',
        'pic_konstruksi',
        'created_at',
        'updated_at',
    ];

    /** 4 kolom teks utama ter-index untuk fallback prefix search agar tetap cepat */
    private const FALLBACK_PREFIX_COLUMNS = [
        'code',
        'pattern',
        'size',
        'mold_number',
    ];

    /** Kolom variasi terbatas yang daftar nilai uniknya aman di-cache singkat */
    private const LOW_CARDINALITY_COLUMNS = [
        'status',
        'machine',
        'type_machine',
        'size',
        'pattern',
        'load_index',
        'type_status',
        'size_status',
        'pic_spec',
        'pic_konstruksi',
        'type_drum',
    ];

    private const DATE_COLUMNS = ['created_at', 'updated_at'];

    /** Batas batch mode All (Opsi 2 + Opsi 3), batas hitung cepat filter, & batas export CSV */
    private const ALL_PAGE_SIZE      = 5000;
    private const FILTERED_COUNT_CAP = 5000;
    private const MAX_EXPORT_ROWS    = 100000;

    /**
     * Halaman utama List TireDescription dengan Hybrid Pagination:
     * - Cursor Pagination untuk halaman 1 & navigasi Next/Back berurutan
     * - Bidirectional Deferred Join untuk loncat ke angka halaman (termasuk halaman terakhir 200.000)
     */
    public function index(Request $request): Response
    {
        $startedAt = microtime(true);

        $validated = $request->validate([
            'search'           => ['nullable', 'string', 'max:80'],
            'sort'             => ['nullable', 'in:' . implode(',', self::ALLOWED_COLUMNS)],
            'direction'        => ['nullable', 'in:asc,desc'],
            'per_page'         => ['nullable', 'in:10,25,50,100,all'],
            'show_all_history' => ['nullable'],
            'col_filters'      => ['nullable'],
            'cursor'           => ['nullable', 'string', 'max:255'],
            'page'             => ['nullable', 'integer', 'min:1'],
        ]);

        $search           = trim((string) ($validated['search'] ?? ''));
        $sort             = $validated['sort'] ?? null;
        $direction        = $validated['direction'] ?? null;
        $perPageRaw       = (string) ($validated['per_page'] ?? '10');
        $isAllMode        = $perPageRaw === 'all';
        $effectivePerPage = $isAllMode ? self::ALL_PAGE_SIZE : (int) $perPageRaw;
        $showAllHistory   = $this->parseBool($request->input('show_all_history', '1'), true);
        $colFilters       = $this->parseColFilters($request->input('col_filters'));
        $isContainsSearch = str_starts_with($search, '*');
        $cursorParam      = trim((string) ($validated['cursor'] ?? ''));
        $requestedPage    = max(1, (int) ($validated['page'] ?? 1));

        if ($isAllMode) {
            ini_set('memory_limit', '512M');
        }

        // Default sorting dikunci di kolom CODE ascending (+ id agar TM1-TM9 berurutan rapi)
        $effectiveSort = $sort ?: 'code';
        $effectiveDir  = ($sort && $direction) ? $direction : 'asc';

        $selectCols = [
            'id',
            'code',
            'status',
            'machine',
            'type_machine',
            'size',
            'pattern',
            'load_index',
            'e_reg',
            'approval_number',
            'mold_number',
            'type_status',
            'size_status',
            'is_latest',
            'type_drum',
            'pic_spec',
            'pic_konstruksi',
            'keterangan',
            'created_at',
            'updated_at',
        ];

        $baseQuery      = $this->buildFilteredQuery($showAllHistory, $search, $colFilters);
        $hasExtraFilter = $search !== '' || $colFilters !== [];

        $rows          = [];
        $nextCursor    = null;
        $prevCursor    = null;
        $hasMore       = false;
        $currentPage   = $requestedPage;
        $totalCount    = null;
        $isCountCapped = false;
        $totalPages    = null;

        if ($cursorParam !== '' || $requestedPage <= 1) {
            // Jalur A: Cursor Pagination (instan untuk halaman 1 & Next/Back berurutan)
            $paginator = (clone $baseQuery)
                ->select($selectCols)
                ->orderBy($effectiveSort, $effectiveDir)
                ->orderBy('id', $effectiveDir)
                ->cursorPaginate($effectivePerPage)
                ->withQueryString();

            $paginator->through(static function (object $row): object {
                $row->created_at = $row->created_at ? substr((string) $row->created_at, 0, 16) : '-';
                $row->updated_at = $row->updated_at ? substr((string) $row->updated_at, 0, 16) : '-';
                return $row;
            });

            $rows       = $paginator->items();
            $nextCursor = $paginator->nextCursor()?->encode();
            $prevCursor = $paginator->previousCursor()?->encode();
            $hasMore    = $paginator->hasMorePages();
            $currentPage = $prevCursor === null ? 1 : $requestedPage;

            [$totalCount, $isCountCapped] = $this->resolveRowCount(
                $baseQuery,
                $showAllHistory,
                $hasExtraFilter,
                $isContainsSearch,
                $prevCursor,
                $hasMore,
                count($rows),
                $isAllMode
            );

            if ($totalCount !== null && !$isCountCapped) {
                $totalPages = max(1, (int) ceil($totalCount / $effectivePerPage));
                $currentPage = min($currentPage, $totalPages);
            }
        } else {
            // Jalur B: Loncat ke angka halaman (Bidirectional Deferred Join)
            [$totalCount, $isCountCapped] = $this->resolveRowCount(
                $baseQuery,
                $showAllHistory,
                $hasExtraFilter,
                $isContainsSearch,
                'has_prev',
                true,
                $effectivePerPage,
                $isAllMode
            );

            if ($totalCount !== null && !$isCountCapped) {
                $totalPages  = max(1, (int) ceil($totalCount / $effectivePerPage));
                $currentPage = min($requestedPage, $totalPages);
            }

            $normalStart = ($currentPage - 1) * $effectivePerPage;
            $useReverse  = $totalCount !== null
                && !$isCountCapped
                && $totalCount > 0
                && $normalStart > intdiv($totalCount, 2);

            if ($useReverse) {
                // Reverse Jump: membaca dari ujung belakang index (instan untuk halaman terakhir / dekat akhir)
                $normalEnd     = min($totalCount, $currentPage * $effectivePerPage);
                $take          = max(0, $normalEnd - $normalStart);
                $reverseOffset = max(0, $totalCount - $normalEnd);
                $reverseDir    = $effectiveDir === 'asc' ? 'desc' : 'asc';

                $ids = $take > 0
                    ? (clone $baseQuery)
                        ->select('id')
                        ->orderBy($effectiveSort, $reverseDir)
                        ->orderBy('id', $reverseDir)
                        ->offset($reverseOffset)
                        ->limit($take)
                        ->pluck('id')
                        ->all()
                    : [];

                $rows    = array_reverse($this->fetchRowsByOrderedIds($ids, $selectCols));
                $hasMore = $currentPage < $totalPages;
            } else {
                // Forward Deferred Jump: hanya memindai index tipis untuk mengambil ID
                $ids = (clone $baseQuery)
                    ->select('id')
                    ->orderBy($effectiveSort, $effectiveDir)
                    ->orderBy('id', $effectiveDir)
                    ->offset($normalStart)
                    ->limit($effectivePerPage + 1)
                    ->pluck('id')
                    ->all();

                $hasMore = count($ids) > $effectivePerPage;
                if ($hasMore) {
                    $ids = array_slice($ids, 0, $effectivePerPage);
                }

                $rows = $this->fetchRowsByOrderedIds($ids, $selectCols);
            }
        }

        $queryMs = round((microtime(true) - $startedAt) * 1000, 1);

        return Inertia::render('TireDescription/index', [
            'tireData' => [
                'data'               => $rows,
                'per_page'           => $perPageRaw,
                'effective_per_page' => $effectivePerPage,
                'current_page'       => $currentPage,
                'total_pages'        => $totalPages,
                'next_cursor'        => $nextCursor,
                'prev_cursor'        => $prevCursor,
                'has_more'           => $hasMore,
                'total_count'        => $totalCount,
                'is_count_capped'    => $isCountCapped,
                'is_all_mode'        => $isAllMode,
                'all_page_size'      => self::ALL_PAGE_SIZE,
                'query_ms'           => $queryMs,
            ],
            'filters' => [
                'search'           => $search,
                'sort'             => $sort,
                'direction'        => $sort ? $effectiveDir : null,
                'per_page'         => $perPageRaw,
                'show_all_history' => $showAllHistory,
                'col_filters'      => $colFilters,
            ],
        ]);
    }

    /**
     * Halaman form tambah Tire Description.
     */
    public function create(): Response
    {
        return Inertia::render('TireDescription/AddFormTireDesc');
    }

    /**
     * Endpoint Lazy Excel Filter: mengambil maksimal 100 nilai unik hanya saat ikon corong diklik.
     */
    public function filterOptions(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'column'           => ['required', 'in:' . implode(',', self::ALLOWED_COLUMNS)],
            'q'                => ['nullable', 'string', 'max:60'],
            'show_all_history' => ['nullable'],
        ]);

        $column         = $validated['column'];
        $keyword        = trim((string) ($validated['q'] ?? ''));
        $showAllHistory = $this->parseBool($request->input('show_all_history', '1'), true);
        $limit          = 100;

        // 1. Kolom variasi terbatas: cache 5 menit agar popup terbuka instan
        if (in_array($column, self::LOW_CARDINALITY_COLUMNS, true)) {
            $cacheKey = "td_distinct_{$column}_" . ($showAllHistory ? 'all' : 'latest');
            $allValues = Cache::remember($cacheKey, 300, static function () use ($column, $showAllHistory): array {
                $q = DB::table('table_tire_descs');
                if (!$showAllHistory) {
                    $q->where('is_latest', 1);
                }

                return $q->select($column)
                    ->distinct()
                    ->orderBy($column)
                    ->limit(250)
                    ->pluck($column)
                    ->map(static fn ($v) => trim((string) ($v ?? '')))
                    ->unique()
                    ->values()
                    ->all();
            });

            if ($keyword !== '') {
                $kwLower = mb_strtolower($keyword);
                $allValues = array_values(array_filter(
                    $allValues,
                    static fn (string $val): bool => str_contains(mb_strtolower($val === '' ? '(kosong)' : $val), $kwLower)
                ));
            }

            return response()->json([
                'values'    => array_slice($allValues, 0, $limit),
                'truncated' => count($allValues) > $limit,
            ]);
        }

        // 2. Kolom tanggal: daftar tanggal unik (YYYY-MM-DD) terbaru lintas SQL Server & MySQL
        if (in_array($column, self::DATE_COLUMNS, true)) {
            $driver   = DB::connection()->getDriverName();
            $dateExpr = $driver === 'sqlsrv'
                ? "CONVERT(VARCHAR(10), {$column}, 120)"
                : "DATE_FORMAT({$column}, '%Y-%m-%d')";

            $q = DB::table('table_tire_descs');
            if (!$showAllHistory) {
                $q->where('is_latest', 1);
            }
            if ($keyword !== '') {
                $cleanKw = str_replace('%', '', $keyword);
                $q->whereRaw("{$dateExpr} LIKE ?", [$cleanKw . '%']);
            }

            $values = $q->selectRaw("{$dateExpr} AS date_val")
                ->distinct()
                ->orderByDesc('date_val')
                ->limit($limit + 1)
                ->pluck('date_val')
                ->map(static fn ($v) => trim((string) ($v ?? '')))
                ->values()
                ->all();

            return response()->json([
                'values'    => array_slice($values, 0, $limit),
                'truncated' => count($values) > $limit,
            ]);
        }

        // 3. Kolom high-cardinality (code, mold_number, approval_number, e_reg): prefix seek + limit 100
        $q = DB::table('table_tire_descs');
        if (!$showAllHistory) {
            $q->where('is_latest', 1);
        }
        if ($keyword !== '') {
            [$pattern] = $this->buildLikePattern($keyword);
            $q->where($column, 'like', $pattern);
        }

        $values = $q->select($column)
            ->distinct()
            ->orderBy($column)
            ->limit($limit + 1)
            ->pluck($column)
            ->map(static fn ($v) => trim((string) ($v ?? '')))
            ->values()
            ->all();

        return response()->json([
            'values'    => array_slice($values, 0, $limit),
            'truncated' => count($values) > $limit,
        ]);
    }

    /**
     * Streaming Export CSV di backend (hemat memori, maksimal 100.000 baris per unduhan).
     */
    public function export(Request $request): StreamedResponse
    {
        set_time_limit(0);

        $search         = trim((string) $request->input('search', ''));
        $showAllHistory = $this->parseBool($request->input('show_all_history', '1'), true);
        $colFilters     = $this->parseColFilters($request->input('col_filters'));

        $requestedCols = array_filter(explode(',', (string) $request->input('columns', '')));
        $exportCols    = array_values(array_intersect($requestedCols, self::ALLOWED_COLUMNS));
        if ($exportCols === []) {
            $exportCols = self::ALLOWED_COLUMNS;
        }

        $labelMap = [
            'code'            => 'CODE',
            'status'          => 'STATUS',
            'machine'         => 'MACHINE',
            'type_machine'    => 'TYPE MACHINE',
            'size'            => 'SIZE',
            'pattern'         => 'PATTERN',
            'load_index'      => 'LOAD INDEX',
            'e_reg'           => 'E REG',
            'approval_number' => 'APPROVAL NUMBER',
            'mold_number'     => 'MOLD NUMBER',
            'type_status'     => 'TYPE STATUS',
            'size_status'     => 'SIZE STATUS',
            'type_drum'       => 'TYPE DRUM',
            'pic_spec'        => 'PIC SPEC',
            'pic_konstruksi'  => 'PIC KONSTRUKSI',
            'created_at'      => 'CREATE AT',
            'updated_at'      => 'UPDATE AT',
        ];

        $filename = 'Tire_Description_' . now()->format('Ymd_His') . '.csv';

        return response()->streamDownload(function () use ($showAllHistory, $search, $colFilters, $exportCols, $labelMap): void {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, array_merge(['NO.'], array_map(static fn (string $c): string => $labelMap[$c], $exportCols)));

            $query   = $this->buildFilteredQuery($showAllHistory, $search, $colFilters);
            $written = 0;

            $query->select(array_values(array_unique(array_merge(['id'], $exportCols))))
                ->orderBy('id')
                ->chunkById(2000, function ($rows) use ($out, $exportCols, &$written): bool {
                    foreach ($rows as $row) {
                        if ($written >= self::MAX_EXPORT_ROWS) {
                            return false;
                        }
                        $written++;
                        $line = [$written];
                        foreach ($exportCols as $col) {
                            $val = $row->{$col} ?? '';
                            if (in_array($col, self::DATE_COLUMNS, true) && $val !== '') {
                                $val = substr((string) $val, 0, 16);
                            }
                            $line[] = $val;
                        }
                        fputcsv($out, $line);
                    }
                    flush();
                    return $written < self::MAX_EXPORT_ROWS;
                }, 'id');

            fclose($out);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }

    /**
     * Menghapus 1 data Tire Description dan memperbarui penanda is_latest pada code terkait.
     */
    public function destroy(int $id): JsonResponse
    {
        $record = TableTireDesc::query()->findOrFail($id);

        DB::transaction(static function () use ($record): void {
            $code      = $record->code;
            $wasLatest = (bool) $record->is_latest;

            $record->delete();

            if ($wasLatest) {
                $prevLatestId = TableTireDesc::query()
                    ->where('code', $code)
                    ->orderByDesc('id')
                    ->value('id');

                if ($prevLatestId) {
                    TableTireDesc::query()->where('id', $prevLatestId)->update(['is_latest' => true]);
                }
            }
        });

        Cache::forget('td_count_latest');

        return response()->json([
            'message' => "Data {$record->code} ({$record->status}) berhasil dihapus.",
        ]);
    }

    // ========================================================================
    // HELPER QUERY, DEFERRED JOIN, SMART SINGLE-BOX SEARCH, & COUNT INSTAN
    // ========================================================================

    /** Mengambil baris lengkap berdasarkan urutan ID hasil Deferred Join (aman batas 2.100 param SQL Server) */
    private function fetchRowsByOrderedIds(array $ids, array $selectCols): array
    {
        if ($ids === []) {
            return [];
        }

        $byId = [];
        foreach (array_chunk($ids, 1000) as $chunk) {
            $chunkRows = DB::table('table_tire_descs')
                ->select($selectCols)
                ->whereIn('id', $chunk)
                ->get();

            foreach ($chunkRows as $row) {
                $row->created_at = $row->created_at ? substr((string) $row->created_at, 0, 16) : '-';
                $row->updated_at = $row->updated_at ? substr((string) $row->updated_at, 0, 16) : '-';
                $byId[$row->id]  = $row;
            }
        }

        $ordered = [];
        foreach ($ids as $id) {
            if (isset($byId[$id])) {
                $ordered[] = $byId[$id];
            }
        }

        return $ordered;
    }

    /** Menyusun query dasar table_tire_descs dengan seluruh filter aktif */
    private function buildFilteredQuery(
        bool $showAllHistory,
        string $search,
        array $colFilters
    ): Builder {
        $query = DB::table('table_tire_descs');

        // Toggle Semua History OFF -> tampilkan revisi terakhir per code via index is_latest
        if (!$showAllHistory) {
            $query->where('is_latest', 1);
        }

        // Smart Single-Box Search: arahkan ke 1 kolom spesifik bila polanya dikenali (Index Seek),
        // fallback ke 4 kolom utama ter-index (awali '*' untuk cari potongan tengah kata)
        if ($search !== '') {
            [$pattern, $isContains] = $this->buildLikePattern($search);

            if (!$isContains) {
                $directColumn = $this->detectDirectSearchColumn($search);
                if ($directColumn !== null) {
                    $query->where($directColumn, 'like', $pattern);
                } else {
                    $query->where(static function (Builder $q) use ($pattern): void {
                        foreach (self::FALLBACK_PREFIX_COLUMNS as $col) {
                            $q->orWhere($col, 'like', $pattern);
                        }
                    });
                }
            } else {
                $query->where(static function (Builder $q) use ($pattern): void {
                    foreach (self::FALLBACK_PREFIX_COLUMNS as $col) {
                        $q->orWhere($col, 'like', $pattern);
                    }
                    $q->orWhere('approval_number', 'like', $pattern)
                        ->orWhere('pic_spec', 'like', $pattern)
                        ->orWhere('pic_konstruksi', 'like', $pattern);
                });
            }
        }

        // Filter checklist per kolom ala Excel
        foreach ($colFilters as $col => $allowedValues) {
            if (!in_array($col, self::ALLOWED_COLUMNS, true) || $allowedValues === []) {
                continue;
            }

            $hasBlank = in_array('__BLANK__', $allowedValues, true);
            $nonBlank = array_values(array_filter($allowedValues, static fn ($v) => $v !== '__BLANK__'));

            if (in_array($col, self::DATE_COLUMNS, true)) {
                $query->where(static function (Builder $q) use ($col, $nonBlank, $hasBlank): void {
                    foreach ($nonBlank as $dateStr) {
                        if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $dateStr)) {
                            $start = $dateStr . ' 00:00:00';
                            $end   = date('Y-m-d', strtotime($dateStr . ' +1 day')) . ' 00:00:00';
                            $q->orWhere(static function (Builder $rq) use ($col, $start, $end): void {
                                $rq->where($col, '>=', $start)->where($col, '<', $end);
                            });
                        }
                    }
                    if ($hasBlank) {
                        $q->orWhereNull($col);
                    }
                });
                continue;
            }

            $query->where(static function (Builder $q) use ($col, $nonBlank, $hasBlank): void {
                if ($nonBlank !== []) {
                    $q->whereIn($col, $nonBlank);
                }
                if ($hasBlank) {
                    $method = $nonBlank !== [] ? 'orWhere' : 'where';
                    $q->{$method}(static function (Builder $bq) use ($col): void {
                        $bq->whereNull($col)->orWhere($col, '');
                    });
                }
            });
        }

        return $query;
    }

    /** Mendeteksi pola awalan kata kunci agar database langsung memakai 1 kolom target */
    private function detectDirectSearchColumn(string $keyword): ?string
    {
        if (preg_match('/^SPC/i', $keyword)) {
            return 'code';
        }
        if (preg_match('/^MLD/i', $keyword)) {
            return 'mold_number';
        }
        if (preg_match('/^APP/i', $keyword)) {
            return 'approval_number';
        }
        if (preg_match('/^TM\d*$/i', $keyword)) {
            return 'status';
        }
        if (preg_match('/^\d{3}\/?\d{0,2}/', $keyword)) {
            return 'size';
        }
        if (preg_match('/^(one|two)\b/i', $keyword)) {
            return 'type_machine';
        }
        if (preg_match('/^(active|inactive)$/i', $keyword)) {
            return 'size_status';
        }
        if (preg_match('/^(pcr|ltr)\b/i', $keyword)) {
            return 'machine';
        }
        if (preg_match('/^E\d+-/i', $keyword)) {
            return 'e_reg';
        }
        if (preg_match('/^DRUM/i', $keyword)) {
            return 'type_drum';
        }
        if (preg_match('/^(test|regular)$/i', $keyword)) {
            return 'type_status';
        }

        return null;
    }

    /**
     * Menghitung jumlah baris secara ringan tanpa memindai ulang 2 juta baris.
     *
     * @return array{0: int|null, 1: bool}
     */
    private function resolveRowCount(
        Builder $baseQuery,
        bool $showAllHistory,
        bool $hasExtraFilter,
        bool $isContainsSearch,
        ?string $prevCursor,
        bool $hasMore,
        int $pageRowCount,
        bool $isAllMode
    ): array {
        if (!$hasExtraFilter) {
            if ($showAllHistory) {
                return [$this->getFastTableRowCount(), false];
            }

            $latestCount = (int) Cache::remember('td_count_latest', 300, static function (): int {
                return DB::table('table_tire_descs')->where('is_latest', 1)->count();
            });

            return [$latestCount, false];
        }

        if ($prevCursor === null && !$hasMore) {
            return [$pageRowCount, false];
        }

        if ($isAllMode && $hasMore && $prevCursor === null) {
            return [self::ALL_PAGE_SIZE, true];
        }

        if ($isContainsSearch) {
            return [null, false];
        }

        $cappedQuery = (clone $baseQuery)->selectRaw('1 AS one_col')->limit(self::FILTERED_COUNT_CAP + 1);
        $count       = (int) DB::query()->fromSub($cappedQuery, 'cnt_sub')->count();

        if ($count > self::FILTERED_COUNT_CAP) {
            return [self::FILTERED_COUNT_CAP, true];
        }

        return [$count, false];
    }

    /** Mengambil total baris instan dari metadata partisi (SQL Server & MySQL) */
    private function getFastTableRowCount(): int
    {
        $driver = DB::connection()->getDriverName();

        if ($driver === 'sqlsrv') {
            $row = DB::table('sys.tables as t')
                ->join('sys.partitions as p', 't.object_id', '=', 'p.object_id')
                ->where('t.name', 'table_tire_descs')
                ->whereIn('p.index_id', [0, 1])
                ->selectRaw('SUM(p.rows) AS total_rows')
                ->first();

            return (int) ($row->total_rows ?? 0);
        }

        if ($driver === 'mysql') {
            $row = DB::table('information_schema.TABLES')
                ->whereRaw('TABLE_SCHEMA = DATABASE()')
                ->where('TABLE_NAME', 'table_tire_descs')
                ->select('TABLE_ROWS')
                ->first();

            return (int) ($row->TABLE_ROWS ?? 0);
        }

        return (int) Cache::remember('td_count_all', 300, static fn (): int => DB::table('table_tire_descs')->count());
    }

    /** Mengubah keyword menjadi pola LIKE lintas database (default prefix; awali '*' untuk contains) */
    private function buildLikePattern(string $keyword): array
    {
        $isContains = str_starts_with($keyword, '*');
        $clean      = str_replace('%', '', $isContains ? ltrim($keyword, '*') : $keyword);

        return [$isContains ? "%{$clean}%" : "{$clean}%", $isContains];
    }

    /** Mem-parsing input col_filters baik berupa array maupun JSON string */
    private function parseColFilters(mixed $raw): array
    {
        if (is_string($raw) && trim($raw) !== '') {
            $decoded = json_decode($raw, true);
            $raw     = is_array($decoded) ? $decoded : [];
        }

        if (!is_array($raw)) {
            return [];
        }

        $clean = [];
        foreach ($raw as $col => $vals) {
            if (!in_array($col, self::ALLOWED_COLUMNS, true) || !is_array($vals)) {
                continue;
            }
            $list = array_values(array_unique(array_map(static fn ($v) => (string) $v, $vals)));
            if ($list !== []) {
                $clean[$col] = array_slice($list, 0, 200);
            }
        }

        return $clean;
    }

    /** Mengonversi parameter boolean dari query string */
    private function parseBool(mixed $value, bool $default = true): bool
    {
        if ($value === null || $value === '') {
            return $default;
        }
        if (is_bool($value)) {
            return $value;
        }
        return !in_array(strtolower((string) $value), ['0', 'false', 'off', 'no'], true);
    }
}
