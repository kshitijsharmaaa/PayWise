from rest_framework.routers import DefaultRouter

from .views import SalaryComponentViewSet

router = DefaultRouter()
router.register('', SalaryComponentViewSet, basename='salary-component')

urlpatterns = router.urls
