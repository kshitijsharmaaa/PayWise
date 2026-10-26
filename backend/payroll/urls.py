from rest_framework.routers import DefaultRouter

from .views import PayrollAdjustmentViewSet, PayrollPeriodViewSet, PayrollRecordViewSet

router = DefaultRouter()
router.register('periods', PayrollPeriodViewSet, basename='payroll-period')
router.register('records', PayrollRecordViewSet, basename='payroll-record')
router.register('adjustments', PayrollAdjustmentViewSet, basename='payroll-adjustment')

urlpatterns = router.urls
