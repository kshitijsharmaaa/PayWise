from rest_framework.routers import DefaultRouter

from .views import SalaryAssignmentViewSet, SalaryComponentViewSet

router = DefaultRouter()
router.register('assignments', SalaryAssignmentViewSet, basename='salary-assignment')
router.register('', SalaryComponentViewSet, basename='salary-component')

urlpatterns = router.urls
