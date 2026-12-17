<?php

namespace App\Services;

use App\Models\Booking;
use App\Models\Court;
use Illuminate\Support\Carbon;

class AdminDashboardService
{
    /**
     * @return array{
     *     total_bookings: int,
     *     pending_bookings: int,
     *     confirmed_bookings: int,
     *     cancelled_bookings: int,
     *     today_bookings: int,
     *     total_courts: int,
     *     available_courts: int,
     *     recent_bookings: array<int, array<string, mixed>>
     * }
     */
    public function getSummary(): array
    {
        $today = Carbon::now(config('app.timezone'))->toDateString();

        $bookingStats = Booking::query()
            ->selectRaw(
                'COUNT(*) AS total_bookings,
                COALESCE(SUM(CASE WHEN status = ? THEN 1 ELSE 0 END), 0) AS pending_bookings,
                COALESCE(SUM(CASE WHEN status = ? THEN 1 ELSE 0 END), 0) AS confirmed_bookings,
                COALESCE(SUM(CASE WHEN status = ? THEN 1 ELSE 0 END), 0) AS cancelled_bookings,
                COALESCE(SUM(CASE WHEN booking_date = ? AND status IN (?, ?) THEN 1 ELSE 0 END), 0) AS today_bookings',
                ['pending', 'confirmed', 'cancelled', $today, 'pending', 'confirmed'],
            )
            ->first();

        $courtStats = Court::query()
            ->selectRaw(
                'COUNT(*) AS total_courts,
                COALESCE(SUM(CASE WHEN LOWER(TRIM(status)) = ? THEN 1 ELSE 0 END), 0) AS available_courts',
                ['available'],
            )
            ->first();

        $recentBookings = Booking::query()
            ->select(['id', 'user_id', 'court_id', 'booking_date', 'start_time', 'status'])
            ->with(['user:id,name', 'court:id,name'])
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->limit(5)
            ->get()
            ->map(static fn (Booking $booking): array => [
                'id' => (int) $booking->id,
                'booking_date' => $booking->booking_date,
                'start_time' => $booking->start_time,
                'status' => $booking->status,
                'user' => $booking->user === null ? null : [
                    'name' => $booking->user->name,
                ],
                'court' => $booking->court === null ? null : [
                    'name' => $booking->court->name,
                ],
            ])
            ->all();

        return [
            'total_bookings' => (int) $bookingStats->total_bookings,
            'pending_bookings' => (int) $bookingStats->pending_bookings,
            'confirmed_bookings' => (int) $bookingStats->confirmed_bookings,
            'cancelled_bookings' => (int) $bookingStats->cancelled_bookings,
            'today_bookings' => (int) $bookingStats->today_bookings,
            'total_courts' => (int) $courtStats->total_courts,
            'available_courts' => (int) $courtStats->available_courts,
            'recent_bookings' => $recentBookings,
        ];
    }
}
