<?php

namespace App\Http\Controllers;

use App\Services\AdminDashboardService;
use Illuminate\Http\JsonResponse;
use Symfony\Component\HttpFoundation\Response;

class AdminDashboardController extends Controller
{
    public function __construct(private AdminDashboardService $dashboardService) {}

    public function summary(): JsonResponse
    {
        try {
            return response()->json([
                'status' => Response::HTTP_OK,
                'data' => $this->dashboardService->getSummary(),
            ], Response::HTTP_OK);
        } catch (\Throwable $exception) {
            report($exception);

            return response()->json([
                'message' => 'Unable to retrieve dashboard summary.',
            ], Response::HTTP_INTERNAL_SERVER_ERROR);
        }
    }
}
