from rest_framework.routers import DefaultRouter
from django.urls import path

from .password_views import PasswordChangeAPIView
from .password_reset_views import PasswordResetConfirmAPIView, PasswordResetRequestAPIView
from .views import CurrentAccountView, DepartmentViewSet, DesignationViewSet, EmployeeViewSet

router = DefaultRouter()
router.register('employees', EmployeeViewSet, basename='employee')
router.register('departments', DepartmentViewSet, basename='department')
router.register('designations', DesignationViewSet, basename='designation')

urlpatterns = [
    path('auth/me/', CurrentAccountView.as_view(), name='current-account'),
    path('auth/change-password/', PasswordChangeAPIView.as_view(), name='employee-password-change'),
    path('auth/password-reset/', PasswordResetRequestAPIView.as_view(), name='password-reset-request'),
    path('auth/password-reset/confirm/', PasswordResetConfirmAPIView.as_view(), name='password-reset-confirm'),
] + router.urls
