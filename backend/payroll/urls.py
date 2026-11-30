from rest_framework.routers import DefaultRouter

from .views import PayrollAdjustmentViewSet, PayrollDeductionRuleViewSet, PayrollPeriodViewSet, PayrollRecordViewSet

router = DefaultRouter()
router.register('periods', PayrollPeriodViewSet, basename='payroll-period')
router.register('deduction-rules', PayrollDeductionRuleViewSet, basename='payroll-deduction-rule')
router.register('records', PayrollRecordViewSet, basename='payroll-record')
router.register('adjustments', PayrollAdjustmentViewSet, basename='payroll-adjustment')

urlpatterns = router.urls
