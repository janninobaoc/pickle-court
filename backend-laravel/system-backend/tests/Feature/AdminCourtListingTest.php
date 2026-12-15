<?php

namespace Tests\Feature;

use App\Models\Court;
use App\Models\User;
use App\Support\TestingDatabaseSafety;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class AdminCourtListingTest extends TestCase
{
    private bool $testTransactionStarted = false;

    protected function setUp(): void
    {
        parent::setUp();

        TestingDatabaseSafety::assertSafe(app());
        $this->assertSame('testing', app()->environment());
        $this->assertSame('mysql', config('database.default'));
        $this->assertSame('system_backend_test', config('database.connections.mysql.database'));
        DB::beginTransaction();
        $this->testTransactionStarted = true;
    }

    protected function tearDown(): void
    {
        if ($this->testTransactionStarted && DB::transactionLevel() > 0) {
            DB::rollBack();
        }

        parent::tearDown();
    }

    public function test_default_pagination_returns_fifteen_records_and_metadata(): void
    {
        Court::factory()->count(16)->create();

        $this->actingAs($this->admin())
            ->getJson('/api/admin/courts')
            ->assertOk()
            ->assertJsonPath('status', 200)
            ->assertJsonPath('data.current_page', 1)
            ->assertJsonPath('data.per_page', 15)
            ->assertJsonPath('data.total', 16)
            ->assertJsonPath('data.last_page', 2)
            ->assertJsonPath('data.from', 1)
            ->assertJsonPath('data.to', 15)
            ->assertJsonCount(15, 'data.data');
    }

    public function test_custom_page_and_page_size_and_maximum_page_size_are_applied(): void
    {
        $timestamp = Carbon::parse('2026-10-01 12:00:00');
        $ids = [];
        foreach (range(1, 5) as $number) {
            $ids[] = Court::factory()->create([
                'name' => "Paging court {$number}",
                'created_at' => $timestamp,
                'updated_at' => $timestamp,
            ])->id;
        }

        $this->actingAs($this->admin())
            ->getJson('/api/admin/courts?per_page=2&page=2')
            ->assertOk()
            ->assertJsonPath('data.current_page', 2)
            ->assertJsonPath('data.per_page', 2)
            ->assertJsonPath('data.total', 5)
            ->assertJsonPath('data.last_page', 3)
            ->assertJsonPath('data.from', 3)
            ->assertJsonPath('data.to', 4)
            ->assertJsonPath('data.data.0.id', $ids[2])
            ->assertJsonPath('data.data.1.id', $ids[1]);

        Court::factory()->count(101)->create();

        $this->actingAs($this->admin())
            ->getJson('/api/admin/courts?per_page=100')
            ->assertOk()
            ->assertJsonPath('data.per_page', 100)
            ->assertJsonPath('data.total', 106)
            ->assertJsonCount(100, 'data.data');
    }

    public function test_positive_out_of_range_page_returns_empty_paginator_metadata(): void
    {
        Court::factory()->count(2)->create();

        $this->actingAs($this->admin())
            ->getJson('/api/admin/courts?page=4&per_page=1')
            ->assertOk()
            ->assertJsonPath('data.current_page', 4)
            ->assertJsonPath('data.per_page', 1)
            ->assertJsonPath('data.total', 2)
            ->assertJsonPath('data.last_page', 2)
            ->assertJsonPath('data.from', null)
            ->assertJsonPath('data.to', null)
            ->assertJsonCount(0, 'data.data');
    }

    public function test_search_matches_partial_name_and_location_case_insensitively(): void
    {
        $nameMatch = Court::factory()->create(['name' => 'QZRacquetHall']);
        $locationMatch = Court::factory()->create(['location' => 'QZCebu City Sports Complex']);
        Court::factory()->create(['name' => 'QZUnrelated Court', 'location' => 'QZDavao']);

        $this->actingAs($this->admin())
            ->getJson('/api/admin/courts?search=%20qzRaCqUeT%20')
            ->assertOk()
            ->assertJsonPath('data.total', 1)
            ->assertJsonFragment(['id' => $nameMatch->id]);

        $this->actingAs($this->admin())
            ->getJson('/api/admin/courts?search=QZCEBU')
            ->assertOk()
            ->assertJsonPath('data.total', 1)
            ->assertJsonFragment(['id' => $locationMatch->id]);
    }

    public function test_whitespace_only_search_is_treated_as_no_filter(): void
    {
        Court::factory()->count(2)->create();

        $this->actingAs($this->admin())
            ->getJson('/api/admin/courts?search=%20%20%20')
            ->assertOk()
            ->assertJsonPath('data.total', 2)
            ->assertJsonCount(2, 'data.data');
    }

    public function test_search_matches_the_frontend_location_fallback_for_null_and_blank_locations(): void
    {
        $nullLocation = Court::factory()->create(['location' => null]);
        $blankLocation = Court::factory()->create(['location' => '   ']);
        Court::factory()->create(['location' => 'Cebu City']);

        foreach (['Location', 'provided'] as $search) {
            $this->actingAs($this->admin())
                ->getJson('/api/admin/courts?' . http_build_query(['search' => $search]))
                ->assertOk()
                ->assertJsonPath('data.total', 2)
                ->assertJsonFragment(['id' => $nullLocation->id])
                ->assertJsonFragment(['id' => $blankLocation->id]);
        }
    }

    public function test_search_treats_like_wildcards_as_literal_substrings(): void
    {
        $percentMatch = Court::factory()->create(['name' => 'Court 100% Ready']);
        $underscoreMatch = Court::factory()->create(['name' => 'Court_Center']);
        $escapeCharacterMatch = Court::factory()->create(['name' => 'Court!Sign']);
        Court::factory()->create(['name' => 'Ordinary Court']);

        $this->actingAs($this->admin())
            ->getJson('/api/admin/courts?search=%25')
            ->assertOk()
            ->assertJsonPath('data.total', 1)
            ->assertJsonFragment(['id' => $percentMatch->id]);

        $this->actingAs($this->admin())
            ->getJson('/api/admin/courts?search=_')
            ->assertOk()
            ->assertJsonPath('data.total', 1)
            ->assertJsonFragment(['id' => $underscoreMatch->id]);

        $this->actingAs($this->admin())
            ->getJson('/api/admin/courts?search=%21')
            ->assertOk()
            ->assertJsonPath('data.total', 1)
            ->assertJsonFragment(['id' => $escapeCharacterMatch->id]);
    }

    public function test_type_filter_matches_normalized_database_values_and_rejects_unsupported_values(): void
    {
        $indoor = Court::factory()->create(['type' => ' indoor ']);
        $outdoor = Court::factory()->create(['type' => 'OUTDOOR']);

        $this->actingAs($this->admin())
            ->getJson('/api/admin/courts?type=INDOOR')
            ->assertOk()
            ->assertJsonPath('data.total', 1)
            ->assertJsonFragment(['id' => $indoor->id]);

        $this->actingAs($this->admin())
            ->getJson('/api/admin/courts?type=Outdoor')
            ->assertOk()
            ->assertJsonPath('data.total', 1)
            ->assertJsonFragment(['id' => $outdoor->id]);

        $this->actingAs($this->admin())
            ->getJson('/api/admin/courts?type=Tennis')
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['type']);
    }

    public function test_availability_filter_matches_normalized_database_values_and_rejects_unsupported_values(): void
    {
        $available = Court::factory()->create(['status' => ' Available ']);
        $unavailable = Court::factory()->create(['status' => 'UNAVAILABLE']);

        $this->actingAs($this->admin())
            ->getJson('/api/admin/courts?availability=%20AVAILABLE%20')
            ->assertOk()
            ->assertJsonPath('data.total', 1)
            ->assertJsonFragment(['id' => $available->id]);

        $this->actingAs($this->admin())
            ->getJson('/api/admin/courts?availability=unavailable')
            ->assertOk()
            ->assertJsonPath('data.total', 1)
            ->assertJsonFragment(['id' => $unavailable->id]);

        $this->actingAs($this->admin())
            ->getJson('/api/admin/courts?availability=active')
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['availability']);
    }

    public function test_search_type_and_availability_combine_with_and_and_search_uses_name_or_location(): void
    {
        $nameMatch = Court::factory()->create([
            'name' => 'Northside Court A',
            'location' => 'South Campus',
            'type' => 'Indoor',
            'status' => 'available',
        ]);
        $locationMatch = Court::factory()->create([
            'name' => 'Central Court B',
            'location' => 'North Campus',
            'type' => 'Indoor',
            'status' => 'unavailable',
        ]);
        Court::factory()->create([
            'name' => 'South Court C',
            'location' => 'West Campus',
            'type' => 'Outdoor',
            'status' => 'available',
        ]);

        $this->actingAs($this->admin())
            ->getJson('/api/admin/courts?search=north')
            ->assertOk()
            ->assertJsonPath('data.total', 2)
            ->assertJsonFragment(['id' => $nameMatch->id])
            ->assertJsonFragment(['id' => $locationMatch->id]);

        $this->actingAs($this->admin())
            ->getJson('/api/admin/courts?search=north&type=Indoor')
            ->assertOk()
            ->assertJsonPath('data.total', 2);

        $this->actingAs($this->admin())
            ->getJson('/api/admin/courts?search=north&availability=available')
            ->assertOk()
            ->assertJsonPath('data.total', 1)
            ->assertJsonFragment(['id' => $nameMatch->id]);

        $this->actingAs($this->admin())
            ->getJson('/api/admin/courts?search=north&type=Indoor&availability=available')
            ->assertOk()
            ->assertJsonPath('data.total', 1)
            ->assertJsonFragment(['id' => $nameMatch->id]);

        $this->actingAs($this->admin())
            ->getJson('/api/admin/courts?type=Indoor&availability=unavailable')
            ->assertOk()
            ->assertJsonPath('data.total', 1)
            ->assertJsonFragment(['id' => $locationMatch->id]);
    }

    public function test_filters_are_applied_before_pagination_and_metadata_describes_filtered_results(): void
    {
        $timestamp = Carbon::parse('2026-10-01 12:00:00');
        $matchingIds = [];
        foreach (range(1, 5) as $number) {
            $matchingIds[] = Court::factory()->create([
                'name' => "Target Court {$number}",
                'type' => 'Indoor',
                'status' => 'available',
                'created_at' => $timestamp,
                'updated_at' => $timestamp,
            ])->id;
        }
        Court::factory()->create(['name' => 'Target Outdoor', 'type' => 'Outdoor', 'status' => 'available']);
        Court::factory()->create(['name' => 'Other Indoor', 'type' => 'Indoor', 'status' => 'unavailable']);

        $expectedPageIds = array_slice(array_reverse($matchingIds), 2, 2);

        $this->actingAs($this->admin())
            ->getJson('/api/admin/courts?search=Target&type=Indoor&availability=available&per_page=2&page=2')
            ->assertOk()
            ->assertJsonPath('data.current_page', 2)
            ->assertJsonPath('data.per_page', 2)
            ->assertJsonPath('data.total', 5)
            ->assertJsonPath('data.last_page', 3)
            ->assertJsonPath('data.from', 3)
            ->assertJsonPath('data.to', 4)
            ->assertJsonPath('data.data.0.id', $expectedPageIds[0])
            ->assertJsonPath('data.data.1.id', $expectedPageIds[1]);
    }

    public function test_empty_filtered_results_return_valid_metadata(): void
    {
        Court::factory()->create(['name' => 'Known Court']);

        $this->actingAs($this->admin())
            ->getJson('/api/admin/courts?search=missing')
            ->assertOk()
            ->assertJsonPath('data.current_page', 1)
            ->assertJsonPath('data.per_page', 15)
            ->assertJsonPath('data.total', 0)
            ->assertJsonPath('data.last_page', 1)
            ->assertJsonPath('data.from', null)
            ->assertJsonPath('data.to', null)
            ->assertJsonCount(0, 'data.data');
    }

    public function test_page_and_page_size_values_are_validated(): void
    {
        foreach (['0', '-1', 'abc'] as $page) {
            $this->actingAs($this->admin())
                ->getJson('/api/admin/courts?' . http_build_query(['page' => $page]))
                ->assertUnprocessable()
                ->assertJsonValidationErrors(['page']);
        }

        foreach (['0', '101', 'abc'] as $perPage) {
            $this->actingAs($this->admin())
                ->getJson('/api/admin/courts?' . http_build_query(['per_page' => $perPage]))
                ->assertUnprocessable()
                ->assertJsonValidationErrors(['per_page']);
        }
    }

    public function test_equal_timestamps_are_ordered_by_descending_id(): void
    {
        $timestamp = Carbon::parse('2026-10-01 12:00:00');
        $ids = [];
        foreach (range(1, 3) as $number) {
            $ids[] = Court::factory()->create([
                'name' => "Stable order court {$number}",
                'created_at' => $timestamp,
                'updated_at' => $timestamp,
            ])->id;
        }

        $this->actingAs($this->admin())
            ->getJson('/api/admin/courts?per_page=3')
            ->assertOk()
            ->assertJsonPath('data.data.0.id', $ids[2])
            ->assertJsonPath('data.data.1.id', $ids[1])
            ->assertJsonPath('data.data.2.id', $ids[0]);
    }

    public function test_public_listing_remains_unpaginated_and_available_only(): void
    {
        $available = Court::factory()->create(['status' => 'available']);
        $unavailable = Court::factory()->create(['status' => 'unavailable']);

        $this->getJson('/api/courts')
            ->assertOk()
            ->assertJsonFragment(['id' => $available->id])
            ->assertJsonMissing(['id' => $unavailable->id])
            ->assertJsonCount(1);
    }

    private function admin(): User
    {
        $admin = User::factory()->make();
        $admin->role = 'admin';

        return $admin;
    }
}
