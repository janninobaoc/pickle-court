<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\Court;
use App\Models\User;
use App\Support\TestingDatabaseSafety;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class AdminDashboardSummaryTest extends TestCase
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
        Carbon::setTestNow();

        if ($this->testTransactionStarted && DB::transactionLevel() > 0) {
            DB::rollBack();
        }

        parent::tearDown();
    }

    public function test_guest_cannot_access_the_dashboard_summary(): void
    {
        $this->getJson('/api/admin/dashboard/summary')
            ->assertUnauthorized();
    }

    public function test_customer_cannot_access_the_dashboard_summary(): void
    {
        $this->actingAs(User::factory()->create())
            ->getJson('/api/admin/dashboard/summary')
            ->assertForbidden();
    }

    public function test_admin_receives_global_booking_counts_for_the_configured_local_date(): void
    {
        config(['app.timezone' => 'Asia/Manila']);
        Carbon::setTestNow(Carbon::parse('2026-04-10 16:30:00', 'UTC'));

        $admin = $this->makeAdmin();
        $customer = User::factory()->create();
        $court = Court::factory()->create();

        $this->makeBooking($customer, $court, 'pending', '2026-04-11');
        $this->makeBooking($customer, $court, 'confirmed', '2026-04-11');
        $this->makeBooking($customer, $court, 'cancelled', '2026-04-11');
        $this->makeBooking($customer, $court, 'pending', '2026-04-10');
        $this->makeBooking($customer, $court, 'confirmed', '2026-04-12');
        $this->makeBooking($customer, $court, 'legacy', '2026-04-12');

        $response = $this->actingAs($admin)
            ->getJson('/api/admin/dashboard/summary')
            ->assertOk()
            ->assertJsonPath('status', 200)
            ->assertJsonPath('data.total_bookings', 6)
            ->assertJsonPath('data.pending_bookings', 2)
            ->assertJsonPath('data.confirmed_bookings', 2)
            ->assertJsonPath('data.cancelled_bookings', 1)
            ->assertJsonPath('data.today_bookings', 2)
            ->assertJsonStructure([
                'status',
                'data' => [
                    'total_bookings',
                    'pending_bookings',
                    'confirmed_bookings',
                    'cancelled_bookings',
                    'today_bookings',
                    'total_courts',
                    'available_courts',
                    'recent_bookings',
                ],
            ]);

        foreach ([
            'total_bookings',
            'pending_bookings',
            'confirmed_bookings',
            'cancelled_bookings',
        ] as $countField) {
            $this->assertIsInt($response->json("data.$countField"));
        }
    }

    public function test_admin_receives_global_court_counts(): void
    {
        $admin = $this->makeAdmin();
        Court::factory()->available()->count(2)->create();
        Court::factory()->unavailable()->create();

        $this->actingAs($admin)
            ->getJson('/api/admin/dashboard/summary')
            ->assertOk()
            ->assertJsonPath('data.total_courts', 3)
            ->assertJsonPath('data.available_courts', 2);
    }

    public function test_recent_bookings_are_limited_ordered_and_include_customer_and_court_names(): void
    {
        $admin = $this->makeAdmin();
        $customer = User::factory()->create(['name' => 'Dashboard Test Customer']);
        $court = Court::factory()->create(['name' => 'Dashboard Test Court']);
        $createdAt = Carbon::parse('2026-04-01 12:00:00', config('app.timezone'));
        $bookingIds = [];

        foreach (range(1, 7) as $number) {
            $booking = $this->makeBooking(
                $customer,
                $court,
                'pending',
                '2026-04-20',
                [
                    'start_time' => sprintf('%02d:00:00', 8 + $number),
                    'created_at' => $createdAt->copy()->addMinutes(intdiv($number, 2)),
                    'updated_at' => $createdAt->copy()->addMinutes(intdiv($number, 2)),
                ],
            );
            $bookingIds[] = $booking->id;
        }

        $response = $this->actingAs($admin)
            ->getJson('/api/admin/dashboard/summary')
            ->assertOk()
            ->assertJsonCount(5, 'data.recent_bookings');

        $expectedIds = array_slice(array_reverse($bookingIds), 0, 5);
        $this->assertSame($expectedIds, array_column($response->json('data.recent_bookings'), 'id'));
        $this->assertSame([
            'id' => $expectedIds[0],
            'booking_date' => '2026-04-20',
            'start_time' => '15:00:00',
            'status' => 'pending',
            'user' => ['name' => 'Dashboard Test Customer'],
            'court' => ['name' => 'Dashboard Test Court'],
        ], $response->json('data.recent_bookings.0'));
    }

    public function test_empty_booking_and_court_tables_return_zero_counts_and_no_recent_bookings(): void
    {
        Booking::query()->delete();
        Court::query()->delete();

        $this->actingAs($this->makeAdmin())
            ->getJson('/api/admin/dashboard/summary')
            ->assertOk()
            ->assertJsonPath('data.total_bookings', 0)
            ->assertJsonPath('data.pending_bookings', 0)
            ->assertJsonPath('data.confirmed_bookings', 0)
            ->assertJsonPath('data.cancelled_bookings', 0)
            ->assertJsonPath('data.today_bookings', 0)
            ->assertJsonPath('data.total_courts', 0)
            ->assertJsonPath('data.available_courts', 0)
            ->assertJsonPath('data.recent_bookings', []);
    }

    private function makeAdmin(): User
    {
        $admin = User::factory()->create();
        $admin->role = 'admin';
        $admin->save();

        return $admin;
    }

    /** @param array<string, mixed> $overrides */
    private function makeBooking(
        User $customer,
        Court $court,
        string $status,
        string $bookingDate,
        array $overrides = [],
    ): Booking {
        return Booking::factory()->create(array_merge([
            'user_id' => $customer->id,
            'court_id' => $court->id,
            'status' => $status,
            'booking_date' => $bookingDate,
        ], $overrides));
    }
}
