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
