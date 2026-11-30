from rest_framework.routers import DefaultRouter

from .views import CompanyHolidayViewSet, LeaveBalanceViewSet, LeavePolicyViewSet, LeaveRequestViewSet

router = DefaultRouter()
router.register('policies', LeavePolicyViewSet, basename='leave-policy')
router.register('holidays', CompanyHolidayViewSet, basename='company-holiday')
router.register('balances', LeaveBalanceViewSet, basename='leave-balance')
router.register('', LeaveRequestViewSet, basename='leave-request')

urlpatterns = router.urls
