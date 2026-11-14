from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import AppraisalViewSet, SalaryHistoryViewSet

router = DefaultRouter()
router.register('', AppraisalViewSet, basename='appraisal')
salary_history_router = DefaultRouter()
salary_history_router.register('', SalaryHistoryViewSet, basename='salary-history')

urlpatterns = [path('salary-history/', include(salary_history_router.urls))] + router.urls
