<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\Court;
use App\Models\User;
use App\Support\TestingDatabaseSafety;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class AdminBookingListingTest extends TestCase
{
    private bool $testTransactionStarted = false;

    protected function setUp(): void
    {
        parent::setUp();

        TestingDatabaseSafety::assertSafe(app());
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

    public function test_guest_cannot_access_admin_booking_listing(): void
    {
        $this->getJson('/api/admin/bookings')
            ->assertUnauthorized();
    }

    public function test_customer_cannot_access_admin_booking_listing(): void
    {
        $customer = User::factory()->create();

        $this->actingAs($customer)
            ->getJson('/api/admin/bookings')
            ->assertForbidden();
    }

    public function test_admin_can_access_booking_listing(): void
    {
        $admin = $this->makeAdmin();

        $this->actingAs($admin)
            ->getJson('/api/admin/bookings')
            ->assertOk()
            ->assertJsonPath('status', 200)
            ->assertJsonPath('data.per_page', 15);
    }

    public function test_admin_can_list_bookings_for_multiple_customers_with_customer_and_court_details(): void
    {
        $admin = $this->makeAdmin();
        $firstCustomer = User::factory()->create([
            'name' => 'First Test Customer',
            'email' => 'first-customer@example.test',
        ]);
        $secondCustomer = User::factory()->create([
            'name' => 'Second Test Customer',
            'email' => 'second-customer@example.test',
        ]);
        $firstCourt = Court::factory()->create(['name' => 'First Test Court']);
        $secondCourt = Court::factory()->create(['name' => 'Second Test Court']);
        $firstBooking = Booking::factory()->create([
            'user_id' => $firstCustomer->id,
            'court_id' => $firstCourt->id,
        ]);
        $secondBooking = Booking::factory()->create([
            'user_id' => $secondCustomer->id,
            'court_id' => $secondCourt->id,
        ]);

        $this->actingAs($admin)
            ->getJson('/api/admin/bookings')
            ->assertOk()
            ->assertJsonPath('data.total', 2)
            ->assertJsonCount(2, 'data.data')
            ->assertJsonFragment([
                'id' => $firstBooking->id,
                'name' => 'First Test Customer',
                'email' => 'first-customer@example.test',
            ])
            ->assertJsonFragment([
                'id' => $secondBooking->id,
                'name' => 'Second Test Customer',
                'email' => 'second-customer@example.test',
            ])
            ->assertJsonFragment([
                'id' => $firstCourt->id,
                'name' => 'First Test Court',
            ])
            ->assertJsonFragment([
                'id' => $secondCourt->id,
                'name' => 'Second Test Court',
            ]);
    }

    public function test_empty_booking_collection_returns_valid_pagination(): void
    {
        Booking::query()->delete();

        $this->actingAs($this->makeAdmin())
            ->getJson('/api/admin/bookings')
            ->assertOk()
            ->assertJsonPath('status', 200)
            ->assertJsonPath('data.current_page', 1)
            ->assertJsonPath('data.data', [])
            ->assertJsonPath('data.per_page', 15)
            ->assertJsonPath('data.last_page', 1)
            ->assertJsonPath('data.total', 0);
    }

    public function test_default_pagination_returns_fifteen_bookings_and_metadata(): void
    {
        $admin = $this->makeAdmin();
        $this->createBookings(16);

        $this->actingAs($admin)
            ->getJson('/api/admin/bookings')
            ->assertOk()
            ->assertJsonPath('data.current_page', 1)
            ->assertJsonPath('data.per_page', 15)
            ->assertJsonPath('data.last_page', 2)
            ->assertJsonPath('data.total', 16)
            ->assertJsonCount(15, 'data.data');
    }

    public function test_custom_per_page_and_page_number_are_applied(): void
    {
        $admin = $this->makeAdmin();
        $this->createBookings(5);

        $this->actingAs($admin)
            ->getJson('/api/admin/bookings?per_page=2&page=2')
            ->assertOk()
            ->assertJsonPath('data.current_page', 2)
            ->assertJsonPath('data.per_page', 2)
            ->assertJsonPath('data.last_page', 3)
            ->assertJsonPath('data.total', 5)
            ->assertJsonCount(2, 'data.data');
    }

    public function test_per_page_accepts_one_and_one_hundred(): void
    {
        $admin = $this->makeAdmin();

        $this->actingAs($admin)
            ->getJson('/api/admin/bookings?per_page=1')
            ->assertOk()
            ->assertJsonPath('data.per_page', 1);

        $this->actingAs($admin)
            ->getJson('/api/admin/bookings?per_page=100')
            ->assertOk()
            ->assertJsonPath('data.per_page', 100);
    }

    public function test_invalid_per_page_values_return_unprocessable_entity(): void
    {
        $admin = $this->makeAdmin();

        foreach (['0', '101', 'not-an-integer'] as $perPage) {
            $this->actingAs($admin)
                ->getJson('/api/admin/bookings?per_page=' . $perPage)
                ->assertUnprocessable()
                ->assertJsonValidationErrors(['per_page']);
        }
    }

    public function test_admin_booking_search_matches_id_reference_customer_and_court_fields(): void
    {
        $admin = $this->makeAdmin();
        $customer = User::factory()->create([
            'name' => 'Mia Santos',
            'email' => 'mia.santos@example.test',
        ]);
        $court = Court::factory()->create(['name' => 'North Court']);
        $booking = Booking::factory()->create([
            'user_id' => $customer->id,
            'court_id' => $court->id,
        ]);

        foreach ([
            (string) $booking->id,
            'BK-' . $booking->id,
            'a SANT',
            'SANTOS@EXAMPLE',
            'north cou',
        ] as $search) {
            $this->actingAs($admin)
                ->getJson('/api/admin/bookings?search=' . rawurlencode($search))
                ->assertOk()
                ->assertJsonPath('data.total', 1)
                ->assertJsonPath('data.data.0.id', $booking->id);
        }
    }

    public function test_admin_booking_search_treats_like_wildcards_and_escape_character_literally(): void
    {
        $admin = $this->makeAdmin();
        $matchingCustomer = User::factory()->create([
            'name' => 'Literal %_! value',
            'email' => 'literal@example.test',
        ]);
        $otherCustomer = User::factory()->create(['name' => 'Another customer']);
        $matchingBooking = Booking::factory()->create(['user_id' => $matchingCustomer->id]);
        Booking::factory()->create(['user_id' => $otherCustomer->id]);

        foreach (['%', '_', '!'] as $character) {
            $this->actingAs($admin)
                ->getJson('/api/admin/bookings?search=' . rawurlencode($character))
                ->assertOk()
                ->assertJsonPath('data.total', 1)
                ->assertJsonPath('data.data.0.id', $matchingBooking->id);
        }
    }

    public function test_admin_booking_related_field_search_stays_scoped_to_each_booking_relationship(): void
    {
        $admin = $this->makeAdmin();
        $matchingCustomer = User::factory()->create([
            'name' => 'A different customer name',
            'email' => 'unique-search-token@example.test',
        ]);
        $matchingBooking = Booking::factory()->create(['user_id' => $matchingCustomer->id]);
        Booking::factory()->create();

        $this->actingAs($admin)
            ->getJson('/api/admin/bookings?search=unique-search-token')
            ->assertOk()
            ->assertJsonPath('data.total', 1)
            ->assertJsonPath('data.data.0.id', $matchingBooking->id);
    }

    public function test_empty_and_whitespace_booking_searches_are_ignored(): void
    {
        $admin = $this->makeAdmin();
        $this->createBookings(2);

        foreach (['search=', 'search=%20%20'] as $query) {
            $this->actingAs($admin)
                ->getJson('/api/admin/bookings?' . $query)
                ->assertOk()
                ->assertJsonPath('data.total', 2);
        }
    }

    public function test_admin_booking_status_filter_supports_each_status(): void
    {
        $admin = $this->makeAdmin();
        $bookings = [];

        foreach (['pending', 'confirmed', 'cancelled'] as $status) {
            $bookings[$status] = Booking::factory()->create(['status' => $status]);
        }

        foreach ($bookings as $status => $booking) {
            $this->actingAs($admin)
                ->getJson('/api/admin/bookings?status=' . $status)
                ->assertOk()
                ->assertJsonPath('data.total', 1)
                ->assertJsonPath('data.data.0.id', $booking->id);
        }
    }

    public function test_admin_booking_status_filter_rejects_unsupported_values(): void
    {
        $this->actingAs($this->makeAdmin())
            ->getJson('/api/admin/bookings?status=refunded')
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['status']);
    }

    public function test_admin_booking_court_filter_handles_existing_unknown_and_deleted_courts(): void
    {
        $admin = $this->makeAdmin();
        $court = Court::factory()->create();
        $booking = Booking::factory()->create(['court_id' => $court->id]);

        $this->actingAs($admin)
            ->getJson('/api/admin/bookings?court_id=' . $court->id)
            ->assertOk()
            ->assertJsonPath('data.total', 1)
            ->assertJsonPath('data.data.0.id', $booking->id);

        $this->actingAs($admin)
            ->getJson('/api/admin/bookings?court_id=99999999')
            ->assertOk()
            ->assertJsonPath('data.total', 0)
            ->assertJsonPath('data.data', []);

        $deletedCourt = Court::factory()->create();
        $deletedCourtId = $deletedCourt->id;
        $deletedCourt->delete();

        $this->actingAs($admin)
            ->getJson('/api/admin/bookings?court_id=' . $deletedCourtId)
            ->assertOk()
            ->assertJsonPath('data.total', 0)
            ->assertJsonPath('data.data', []);
    }

    public function test_admin_booking_date_filters_use_inclusive_bounds_and_allow_partial_ranges(): void
    {
        $admin = $this->makeAdmin();
        $before = Booking::factory()->create(['booking_date' => '2099-05-09']);
        $lowerBoundary = Booking::factory()->create(['booking_date' => '2099-05-10']);
        $upperBoundary = Booking::factory()->create(['booking_date' => '2099-05-11']);
        $after = Booking::factory()->create(['booking_date' => '2099-05-12']);

        $this->actingAs($admin)
            ->getJson('/api/admin/bookings?from_date=2099-05-10&to_date=2099-05-11')
            ->assertOk()
            ->assertJsonPath('data.total', 2)
            ->assertJsonFragment(['id' => $lowerBoundary->id])
            ->assertJsonFragment(['id' => $upperBoundary->id]);

        $fromOnly = $this->actingAs($admin)->getJson('/api/admin/bookings?from_date=2099-05-10');
        $fromOnly->assertOk()->assertJsonPath('data.total', 3);
        $this->assertNotContains(
            $before->id,
            collect($fromOnly->json('data.data'))->pluck('id')->all()
        );

        $toOnly = $this->actingAs($admin)->getJson('/api/admin/bookings?to_date=2099-05-11');
        $toOnly->assertOk()->assertJsonPath('data.total', 3);
        $this->assertNotContains(
            $after->id,
            collect($toOnly->json('data.data'))->pluck('id')->all()
        );
    }

    public function test_admin_booking_date_filters_reject_invalid_dates_and_inverted_ranges(): void
    {
        $admin = $this->makeAdmin();

        $this->actingAs($admin)
            ->getJson('/api/admin/bookings?from_date=2099-02-30')
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['from_date']);

        $this->actingAs($admin)
            ->getJson('/api/admin/bookings?to_date=2099-13-01')
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['to_date']);

        $this->actingAs($admin)
            ->getJson('/api/admin/bookings?to_date=2099-05-10&from_date=2099-05-11')
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['to_date']);
    }

    public function test_admin_booking_filters_combine_with_and_while_search_fields_use_or(): void
    {
        $admin = $this->makeAdmin();
        $matchingCustomer = User::factory()->create(['name' => 'Needle Customer']);
        $matchingCourt = Court::factory()->create(['name' => 'Needle Court']);
        $nameMatch = Booking::factory()->create([
            'user_id' => $matchingCustomer->id,
            'status' => 'pending',
            'booking_date' => '2099-06-10',
        ]);
        $courtMatch = Booking::factory()->create([
            'court_id' => $matchingCourt->id,
            'status' => 'confirmed',
            'booking_date' => '2099-06-10',
        ]);
        Booking::factory()->create([
            'user_id' => $matchingCustomer->id,
            'status' => 'pending',
            'booking_date' => '2099-06-10',
        ]);
        Booking::factory()->create([
            'user_id' => $matchingCustomer->id,
            'status' => 'pending',
            'booking_date' => '2099-06-11',
        ]);

        $this->actingAs($admin)
            ->getJson('/api/admin/bookings?search=needle')
            ->assertOk()
            ->assertJsonPath('data.total', 4);

        $this->actingAs($admin)
            ->getJson('/api/admin/bookings?search=needle&status=pending&court_id=' . $nameMatch->court_id
                . '&from_date=2099-06-10&to_date=2099-06-10')
            ->assertOk()
            ->assertJsonPath('data.total', 1)
            ->assertJsonPath('data.data.0.id', $nameMatch->id);

        $this->actingAs($admin)
            ->getJson('/api/admin/bookings?search=needle&court_id=' . $courtMatch->court_id . '&status=confirmed')
            ->assertOk()
            ->assertJsonPath('data.total', 1)
            ->assertJsonPath('data.data.0.id', $courtMatch->id);
    }

    public function test_admin_booking_filters_are_applied_before_pagination_and_keep_stable_ordering(): void
    {
        $admin = $this->makeAdmin();
        $createdAt = now()->subDay();
        $pendingBookings = [];

        foreach (range(1, 3) as $index) {
            $pendingBookings[] = Booking::factory()->create([
                'status' => 'pending',
                'created_at' => $createdAt,
                'updated_at' => $createdAt,
            ]);
        }

        Booking::factory()->count(2)->create(['status' => 'cancelled']);

        $expectedOrder = collect($pendingBookings)
            ->sortByDesc('id')
            ->values();

        $this->actingAs($admin)
            ->getJson('/api/admin/bookings?status=pending&per_page=2&page=2')
            ->assertOk()
            ->assertJsonPath('data.total', 3)
            ->assertJsonPath('data.last_page', 2)
            ->assertJsonPath('data.from', 3)
            ->assertJsonPath('data.to', 3)
            ->assertJsonPath('data.data.0.id', $expectedOrder[2]->id);
    }

    public function test_admin_booking_empty_filtered_results_keep_valid_pagination_metadata(): void
    {
        Booking::factory()->create(['status' => 'pending']);

        $this->actingAs($this->makeAdmin())
            ->getJson('/api/admin/bookings?status=cancelled&per_page=2&page=1')
            ->assertOk()
            ->assertJsonPath('status', 200)
            ->assertJsonPath('data.current_page', 1)
            ->assertJsonPath('data.last_page', 1)
            ->assertJsonPath('data.per_page', 2)
            ->assertJsonPath('data.total', 0)
            ->assertJsonPath('data.from', null)
            ->assertJsonPath('data.to', null)
            ->assertJsonPath('data.data', []);
    }

    public function test_admin_booking_listing_validates_page_search_length_and_court_id(): void
    {
        $admin = $this->makeAdmin();
        $invalidQueries = [
            'page=0' => 'page',
            'page=-1' => 'page',
            'page=1.5' => 'page',
            'page=not-an-integer' => 'page',
            'search=' . str_repeat('a', 101) => 'search',
            'court_id=0' => 'court_id',
            'court_id=not-an-integer' => 'court_id',
        ];

        foreach ($invalidQueries as $query => $field) {
            $this->actingAs($admin)
                ->getJson('/api/admin/bookings?' . $query)
                ->assertUnprocessable()
                ->assertJsonValidationErrors([$field]);
        }
    }

    public function test_customer_booking_listing_remains_scoped_to_the_authenticated_customer(): void
    {
        $customer = User::factory()->create();
        $otherCustomer = User::factory()->create();
        $customerBooking = Booking::factory()->create(['user_id' => $customer->id]);
        Booking::factory()->create(['user_id' => $otherCustomer->id]);

        $this->actingAs($customer)
            ->getJson('/api/bookings')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $customerBooking->id)
            ->assertJsonPath('data.0.user_id', $customer->id);
    }

    public function test_customer_cannot_retrieve_another_customers_booking(): void
    {
        $customer = User::factory()->create();
        $otherCustomer = User::factory()->create();
        $otherBooking = Booking::factory()->create(['user_id' => $otherCustomer->id]);

        $this->actingAs($customer)
            ->getJson('/api/bookings/' . $otherBooking->id)
            ->assertNotFound();
    }

    private function makeAdmin(): User
    {
        $admin = User::factory()->create();
        $admin->role = 'admin';
        $admin->save();

        return $admin;
    }

    private function createBookings(int $count): void
    {
        $customer = User::factory()->create();
        $court = Court::factory()->create();

        Booking::factory()
            ->count($count)
            ->create([
                'user_id' => $customer->id,
                'court_id' => $court->id,
            ]);
    }
}
