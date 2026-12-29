<?php

use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

beforeEach(function () {
    $this->actingAs(User::factory()->create([
        'email_verified_at' => now(),
    ]));
});

function createTireDescription(array $overrides = []): void
{
    DB::table('table_tire_descs')->insert(array_merge([
        'code' => 'TIR-000001',
        'status' => 'TM1',
        'machine' => 'PCR S',
        'type_machine' => 'Two Stage',
        'size' => '205/55R16',
        'pattern' => 'RoadMax',
        'load_index' => '91V',
        'e_reg' => 'E4',
        'approval_number' => 'APP-001',
        'mold_number' => 'MOLD-001',
        'type_status' => 'Regular',
        'pic_spec' => 'Tester One',
        'pic_konstruksi' => 'Tester Two',
        'size_status' => 'Active',
        'type_drum' => null,
        'keterangan' => null,
        'created_at' => now(),
        'updated_at' => now(),
    ], $overrides));
}

it('finds literal prefixes across searchable columns and keeps exact pagination totals', function () {
    createTireDescription([
        'code' => 'TIR-000002',
        'size' => '205/55R16',
    ]);
    createTireDescription([
        'code' => 'TIR-000001',
        'size' => '195/65R15',
        'pattern' => 'Road-205/55-Plus',
    ]);
    for ($index = 4; $index <= 12; $index++) {
        createTireDescription([
            'code' => sprintf('TIR-%06d', $index),
            'size' => '205/55R16',
        ]);
    }
    createTireDescription([
        'code' => 'TIR-000003',
        'size' => '195/65R15',
        'pattern' => 'RoadMax',
    ]);

    $this->get(route('tire-description.index', [
        'search' => '205/55',
        'per_page' => 10,
        'sort' => 'code',
    ]))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('TireDescription/index')
            ->where('filters.search', '205/55')
            ->where('tireData.total', 10)
            ->where('tireData.last_page', 1)
            ->where('tireData.data.0.code', 'TIR-000002'));
});

it('treats SQL LIKE wildcard characters in the search as literal text', function () {
    createTireDescription([
        'code' => 'TIR-000001',
        'pattern' => '%Max',
    ]);
    createTireDescription([
        'code' => 'TIR-000002',
        'pattern' => 'XMax',
    ]);

    $this->get(route('tire-description.index', ['search' => '%M']))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('tireData.total', 1)
            ->where('tireData.data.0.code', 'TIR-000001'));
});

it('does not execute a database search for a one-character term', function () {
    createTireDescription();
    createTireDescription(['code' => 'TIR-000002']);

    $this->get(route('tire-description.index', ['search' => 'T']))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('filters.search', '')
            ->where('tireData.total', 2));
});

it('allows sorting by the displayed type machine column', function () {
    createTireDescription([
        'code' => 'TIR-000001',
        'type_machine' => 'Two Stage',
    ]);
    createTireDescription([
        'code' => 'TIR-000002',
        'type_machine' => 'One Stage',
    ]);

    $this->get(route('tire-description.index', [
        'sort' => 'type_machine',
        'direction' => 'asc',
    ]))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('tireData.data.0.code', 'TIR-000002'));
});

it('searches common status and type-machine values through structured fields', function () {
    createTireDescription([
        'code' => 'TIR-STATUS',
        'status' => 'TM3',
        'type_machine' => 'One Stage',
    ]);
    createTireDescription([
        'code' => 'TM3-CODE',
        'status' => 'TM1',
        'type_machine' => 'One Stage',
    ]);
    createTireDescription([
        'code' => 'TIR-TWO-STAGE',
        'type_machine' => 'Two Stage',
    ]);
    createTireDescription([
        'code' => 'TWO STAGE-CODE',
        'type_machine' => 'One Stage',
    ]);

    expect(Schema::hasIndex('table_tire_descs', 'table_tire_descs_status_index'))->toBeTrue()
        ->and(Schema::hasIndex('table_tire_descs', 'table_tire_descs_type_machine_index'))->toBeTrue();

    $queries = [];
    DB::listen(function ($query) use (&$queries) {
        if (str_contains($query->sql, 'table_tire_descs')) {
            $queries[] = $query->sql;
        }
    });

    $this->get(route('tire-description.index', ['search' => 'TM3']))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('tireData.total', 2));
    $statusSql = strtolower(implode(' ', $queries));
    expect($statusSql)->toContain('"status" = ?')
        ->not->toContain('"type_machine" like');

    $queries = [];
    $this->get(route('tire-description.index', ['search' => 'two stage']))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('tireData.total', 2));
    $typeMachineSql = strtolower(implode(' ', $queries));
    expect($typeMachineSql)->toContain('"type_machine" = ?')
        ->not->toContain('"size" like');
});

it('exports the active page and all matching rows with the current search and sort', function () {
    for ($index = 1; $index <= 11; $index++) {
        createTireDescription([
            'code' => sprintf('TIR-%06d', $index),
            'pattern' => 'RoadMax',
        ]);
    }
    createTireDescription([
        'code' => 'OTHER-000001',
        'pattern' => 'OtherPattern',
    ]);

    $pageResponse = $this->get(route('tire-description.export', [
        'format' => 'csv',
        'scope' => 'page',
        'page' => 2,
        'per_page' => 10,
        'search' => 'RoadMax',
        'sort' => 'code',
        'direction' => 'desc',
    ]))->assertOk()->assertDownload('tire-description-page.csv');
    $pageCsv = $pageResponse->streamedContent();

    expect($pageCsv)->toContain('TIR-000001')
        ->not->toContain('TIR-000002')
        ->not->toContain('OTHER-000001');

    $allResponse = $this->get(route('tire-description.export', [
        'format' => 'csv',
        'scope' => 'all',
        'search' => 'RoadMax',
        'sort' => 'code',
        'direction' => 'desc',
    ]))->assertOk();
    $allCsv = $allResponse->streamedContent();

    expect(substr_count($allCsv, 'TIR-'))->toBe(11);
    expect($allCsv)->toContain('TIR-000011')
        ->not->toContain('OTHER-000001');

    $txtResponse = $this->get(route('tire-description.export', [
        'format' => 'txt',
        'scope' => 'all',
        'search' => 'RoadMax',
    ]))->assertOk()->assertDownload('tire-description-all.txt');
    expect($txtResponse->streamedContent())->toContain("id\tcode\tstatus");
});

it('imports CSV rows without overwriting existing IDs', function () {
    createTireDescription(['code' => 'TIR-EXISTING']);

    $csv = implode(',', [
        'id',
        'code',
        'status',
        'size',
        'pattern',
        'load_index',
        'e_reg',
        'approval_number',
        'mold_number',
        'type_status',
        'pic_spec',
        'pic_konstruksi',
        'size_status',
    ])."\n".implode(',', [
        '',
        'TIR-IMPORTED',
        'TM1',
        '195/65R15',
        'RoadMax',
        '91V',
        'E4',
        'APP-002',
        'MOLD-002',
        'Regular',
        'Tester One',
        'Tester Two',
        'Active',
    ]);
    $file = UploadedFile::fake()->createWithContent('tire-description.csv', $csv);

    $this->post(route('tire-description.import'), [
        'format' => 'csv',
        'file' => $file,
    ])->assertRedirect();

    expect(DB::table('table_tire_descs')->where('code', 'TIR-IMPORTED')->exists())->toBeTrue();
    expect(DB::table('table_tire_descs')->count())->toBe(2);

    $existingId = DB::table('table_tire_descs')->where('code', 'TIR-EXISTING')->value('id');
    $duplicateCsv = preg_replace(
        '/\n,TIR-IMPORTED,/',
        "\n{$existingId},TIR-OVERWRITTEN,",
        $csv,
        1
    );
    $duplicateFile = UploadedFile::fake()->createWithContent('duplicate.csv', $duplicateCsv);

    $this->post(route('tire-description.import'), [
        'format' => 'csv',
        'file' => $duplicateFile,
    ])->assertSessionHasErrors('file');

    expect(DB::table('table_tire_descs')->where('code', 'TIR-EXISTING')->exists())->toBeTrue();
    expect(DB::table('table_tire_descs')->where('code', 'TIR-OVERWRITTEN')->exists())->toBeFalse();
});

it('imports CSV files using the previous export display-name headers', function () {
    $csv = implode(',', [
        'CODE',
        'STATUS',
        'MACHINE',
        'TYPE MACHINE',
        'SIZE',
        'PATTERN',
        'LOAD INDEX',
        'E REG',
        'APPROVAL NUMBER',
        'MOLD NUMBER',
        'TYPE STATUS',
        'SIZE STATUS',
        'TYPE DRUM',
        'PIC SPEC',
        'PIC KONSTRUKSI',
        'CREATE AT',
        'UPDATE AT',
    ])."\n".implode(',', [
        'TIR-LEGACY-CSV',
        'TM1',
        'PCR S',
        'Two Stage',
        '205/55R16',
        'RoadMax',
        '91V',
        'E4',
        'APP-003',
        'MOLD-003',
        'Regular',
        'Active',
        '',
        'Tester One',
        'Tester Two',
        '',
        '',
    ]);
    $file = UploadedFile::fake()->createWithContent('legacy-export.csv', $csv);

    $this->post(route('tire-description.import'), [
        'format' => 'csv',
        'file' => $file,
    ])->assertRedirect();

    expect(DB::table('table_tire_descs')->where('code', 'TIR-LEGACY-CSV')->exists())->toBeTrue();
});

it('imports generated SQL while preserving quoted text and rejects arbitrary SQL', function () {
    createTireDescription([
        'code' => 'TIR-SQL-SOURCE',
        'pattern' => "Road's; Max",
        'keterangan' => "line one\nline two",
    ]);

    $response = $this->get(route('tire-description.export', [
        'format' => 'sql',
        'scope' => 'all',
    ]))->assertOk()->assertDownload('tire-description-all.sql');
    $sql = preg_replace('/VALUES \([0-9]+,/', 'VALUES (900001,', $response->streamedContent(), 1);
    $file = UploadedFile::fake()->createWithContent('tire-description.sql', $sql);

    $this->post(route('tire-description.import'), [
        'format' => 'sql',
        'file' => $file,
    ])->assertRedirect();

    $imported = DB::table('table_tire_descs')->where('id', 900001)->first();
    expect($imported->pattern)->toBe("Road's; Max")
        ->and($imported->keterangan)->toBe("line one\nline two");

    $invalidFile = UploadedFile::fake()->createWithContent(
        'malicious.sql',
        'DROP TABLE table_tire_descs;'
    );
    $this->post(route('tire-description.import'), [
        'format' => 'sql',
        'file' => $invalidFile,
    ])->assertSessionHasErrors('file');

    expect(DB::table('table_tire_descs')->where('code', 'TIR-SQL-SOURCE')->exists())->toBeTrue();
});
