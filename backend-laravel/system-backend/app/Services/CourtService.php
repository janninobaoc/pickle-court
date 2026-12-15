<?php

namespace App\Services;

use App\Models\Court;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;

class CourtService
{
    public function getAllCourts(
        int $perPage = 15,
        int $page = 1,
        ?string $search = null,
        ?string $type = null,
        ?string $availability = null,
    ): LengthAwarePaginator
    {
        $courts = Court::query();

        if ($search !== null && $search !== '') {
            $escapedSearch = strtr($search, [
                '!' => '!!',
                '%' => '!%',
                '_' => '!_',
            ]);
            $searchPattern = '%' . $escapedSearch . '%';
            $matchesLocationFallback = stripos('Location not provided', $search) !== false;

            $courts->where(function ($query) use ($searchPattern, $matchesLocationFallback) {
                $query
                    ->whereRaw("LOWER(name) LIKE LOWER(?) ESCAPE '!'", [$searchPattern])
                    ->orWhereRaw("LOWER(location) LIKE LOWER(?) ESCAPE '!'", [$searchPattern]);

                if ($matchesLocationFallback) {
                    $query
                        ->orWhereNull('location')
                        ->orWhereRaw("TRIM(location) = ''");
                }
            });
        }

        if ($type !== null) {
            $courts->whereRaw('LOWER(TRIM(type)) = ?', [strtolower($type)]);
        }

        if ($availability !== null) {
            $courts->whereRaw('LOWER(TRIM(status)) = ?', [strtolower($availability)]);
        }

        return $courts
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->paginate($perPage, ['*'], 'page', $page);
    }

    public function getAvailableCourts()
    {
        return Court::where('status', 'available')->get();
    }

    public function getCourtById(int $id)
    {
        return Court::findOrFail($id);
    }

    public function createCourt(array $courtData)
    {
        return Court::create($courtData);
    }
    public function updateCourt(Court $court, array $courtData)
    {
        $court->update($courtData);

        return $court;
    }
    public function deleteCourt(Court $court)
    {
        $court->delete();
    }
}
