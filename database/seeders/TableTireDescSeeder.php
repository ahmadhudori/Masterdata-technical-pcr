<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class TableTireDescSeeder extends Seeder
{
    /**
     * Mengisi 2.000.000 data dummy realistis (500.000 code x 4 status TM1-TM4)
     * dengan optimasi khusus SQL Server (T-SQL batch) dan fallback cepat untuk MySQL.
     */
    public function run(): void
    {
        set_time_limit(0);
        ini_set('memory_limit', '512M');

        DB::connection()->disableQueryLog();

        $totalRows = max(4, (int) env('TIRE_DESC_SEED_ROWS', 2000000));
        // Bulatkan ke kelipatan 4 agar setiap code memiliki paket TM1-TM4 utuh (TM4 = is_latest)
        $totalRows = (int) (floor($totalRows / 4) * 4);
        $driver    = DB::connection()->getDriverName();
        $startedAt = microtime(true);

        $this->command?->info("Membersihkan table_tire_descs & mulai seeding " . number_format($totalRows) . " baris ({$driver})...");
        DB::table('table_tire_descs')->truncate();

        if ($driver === 'sqlsrv') {
            $this->seedSqlServer($totalRows);
        } else {
            $this->seedGenericBulk($totalRows, $driver === 'mysql' ? 1000 : 100);
        }

        $elapsed = round(microtime(true) - $startedAt, 2);
        $this->command?->info("Selesai! " . number_format($totalRows) . " baris berhasil dimasukkan dalam {$elapsed} detik.");
    }

    /**
     * Seeding set-based T-SQL per 100.000 baris agar log transaksi tetap ringan dan sangat cepat.
     */
    private function seedSqlServer(int $totalRows): void
    {
        $batchSize = 100000;

        for ($offset = 0; $offset < $totalRows; $offset += $batchSize) {
            $count = (int) min($batchSize, $totalRows - $offset);
            $off   = (int) $offset;

            $sql = <<<SQL
WITH
    L0 AS (SELECT 1 AS c UNION ALL SELECT 1),
    L1 AS (SELECT 1 AS c FROM L0 AS A CROSS JOIN L0 AS B),
    L2 AS (SELECT 1 AS c FROM L1 AS A CROSS JOIN L1 AS B),
    L3 AS (SELECT 1 AS c FROM L2 AS A CROSS JOIN L2 AS B),
    L4 AS (SELECT 1 AS c FROM L3 AS A CROSS JOIN L3 AS B),
    L5 AS (SELECT 1 AS c FROM L4 AS A CROSS JOIN L4 AS B),
    Nums AS (
        SELECT TOP ({$count})
            CAST(ROW_NUMBER() OVER (ORDER BY (SELECT NULL)) + {$off} AS BIGINT) AS n
        FROM L5
    ),
    Base AS (
        SELECT
            n,
            ((n - 1) / 4) + 1 AS code_idx,
            ((n - 1) % 4) + 1 AS rev_no
        FROM Nums
    )
INSERT INTO [table_tire_descs] (
    [code], [status], [machine], [type_machine], [size], [pattern],
    [load_index], [e_reg], [approval_number], [mold_number], [type_status],
    [pic_spec], [pic_konstruksi], [size_status], [is_latest], [type_drum],
    [keterangan], [created_at], [updated_at]
)
SELECT
    CONCAT('SPC-', RIGHT('0000000' + CAST(code_idx AS VARCHAR(10)), 7)),
    CONCAT('TM', rev_no),
    CASE WHEN code_idx % 2 = 0 THEN 'PCR S' ELSE 'LTR S' END,
    CASE WHEN (code_idx / 2) % 2 = 0 THEN 'One Stage' ELSE 'Two Stage' END,
    CASE (code_idx % 8)
        WHEN 0 THEN '185/65R15'
        WHEN 1 THEN '195/65R15'
        WHEN 2 THEN '205/55R16'
        WHEN 3 THEN '215/60R16'
        WHEN 4 THEN '225/45R17'
        WHEN 5 THEN '235/55R18'
        WHEN 6 THEN '245/40R19'
        ELSE '265/65R17'
    END,
    CASE (code_idx % 6)
        WHEN 0 THEN 'ECOSAVER'
        WHEN 1 THEN 'SPORTMAX'
        WHEN 2 THEN 'TOURING PRO'
        WHEN 3 THEN 'ALL TERRAIN'
        WHEN 4 THEN 'COMFORT GT'
        ELSE 'ULTRA GRIP'
    END,
    CASE (code_idx % 5)
        WHEN 0 THEN '88H'
        WHEN 1 THEN '91V'
        WHEN 2 THEN '94W'
        WHEN 3 THEN '98Y'
        ELSE '102H'
    END,
    CONCAT('E4-', RIGHT('00000' + CAST((code_idx % 99999) + 1 AS VARCHAR(10)), 5)),
    CONCAT('APP-', RIGHT('0000000' + CAST(n AS VARCHAR(10)), 7)),
    CONCAT('MLD-', RIGHT('000000' + CAST(((code_idx - 1) % 50000) + 1 AS VARCHAR(10)), 6)),
    CASE WHEN rev_no < 4 THEN 'Test' ELSE 'Regular' END,
    CASE (code_idx % 5)
        WHEN 0 THEN 'Budi Santoso'
        WHEN 1 THEN 'Andi Wijaya'
        WHEN 2 THEN 'Rina Kusuma'
        WHEN 3 THEN 'Dedi Pratama'
        ELSE 'Siti Rahma'
    END,
    CASE (code_idx % 4)
        WHEN 0 THEN 'Hendra Putra'
        WHEN 1 THEN 'Agus Setiawan'
        WHEN 2 THEN 'Fajar Nugroho'
        ELSE 'Dewi Lestari'
    END,
    CASE WHEN code_idx % 5 = 0 THEN 'Inactive' ELSE 'Active' END,
    CASE WHEN rev_no = 4 THEN 1 ELSE 0 END,
    CONCAT('DRUM-', (code_idx % 12) + 1),
    CONCAT('Dummy spec revisi TM', rev_no, ' untuk SPC-', RIGHT('0000000' + CAST(code_idx AS VARCHAR(10)), 7)),
    DATEADD(DAY, -((code_idx % 365) + (4 - rev_no) * 7), GETDATE()),
    DATEADD(DAY, -((code_idx % 365) + (4 - rev_no) * 7), GETDATE())
FROM Base;
SQL;

            DB::unprepared($sql);
            $done = min($offset + $count, $totalRows);
            $this->command?->line("  -> Progress: " . number_format($done) . " / " . number_format($totalRows));
        }
    }

    /**
     * Fallback cepat tanpa Faker untuk MySQL / SQLite milik rekan tim.
     */
    private function seedGenericBulk(int $totalRows, int $chunkSize): void
    {
        $sizes    = ['185/65R15', '195/65R15', '205/55R16', '215/60R16', '225/45R17', '235/55R18', '245/40R19', '265/65R17'];
        $patterns = ['ECOSAVER', 'SPORTMAX', 'TOURING PRO', 'ALL TERRAIN', 'COMFORT GT', 'ULTRA GRIP'];
        $loads    = ['88H', '91V', '94W', '98Y', '102H'];
        $picSpecs = ['Budi Santoso', 'Andi Wijaya', 'Rina Kusuma', 'Dedi Pratama', 'Siti Rahma'];
        $picKons  = ['Hendra Putra', 'Agus Setiawan', 'Fajar Nugroho', 'Dewi Lestari'];
        $now      = now()->toDateTimeString();

        $rows = [];
        for ($n = 1; $n <= $totalRows; $n++) {
            $codeIdx = intdiv($n - 1, 4) + 1;
            $revNo   = (($n - 1) % 4) + 1;
            $code    = sprintf('SPC-%07d', $codeIdx);

            $rows[] = [
                'code'            => $code,
                'status'          => 'TM' . $revNo,
                'machine'         => ($codeIdx % 2 === 0) ? 'PCR S' : 'LTR S',
                'type_machine'    => (intdiv($codeIdx, 2) % 2 === 0) ? 'One Stage' : 'Two Stage',
                'size'            => $sizes[$codeIdx % 8],
                'pattern'         => $patterns[$codeIdx % 6],
                'load_index'      => $loads[$codeIdx % 5],
                'e_reg'           => sprintf('E4-%05d', ($codeIdx % 99999) + 1),
                'approval_number' => sprintf('APP-%07d', $n),
                'mold_number'     => sprintf('MLD-%06d', (($codeIdx - 1) % 50000) + 1),
                'type_status'     => ($revNo < 4) ? 'Test' : 'Regular',
                'pic_spec'        => $picSpecs[$codeIdx % 5],
                'pic_konstruksi'  => $picKons[$codeIdx % 4],
                'size_status'     => ($codeIdx % 5 === 0) ? 'Inactive' : 'Active',
                'is_latest'       => ($revNo === 4) ? 1 : 0,
                'type_drum'       => 'DRUM-' . (($codeIdx % 12) + 1),
                'keterangan'      => "Dummy spec revisi TM{$revNo} untuk {$code}",
                'created_at'      => $now,
                'updated_at'      => $now,
            ];

            if (count($rows) === $chunkSize) {
                DB::table('table_tire_descs')->insert($rows);
                $rows = [];
                if ($n % 100000 === 0) {
                    $this->command?->line("  -> Progress: " . number_format($n) . " / " . number_format($totalRows));
                }
            }
        }

        if ($rows !== []) {
            DB::table('table_tire_descs')->insert($rows);
        }
    }
}