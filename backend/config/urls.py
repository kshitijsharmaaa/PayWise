"""
URL configuration for config project.

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/6.1/topics/http/urls/
Examples:
Function views
    1. Add an import:  from my_app import views
    2. Add a URL to urlpatterns:  path('', views.home, name='home')
Class-based views
    1. Add an import:  from other_app.views import Home
    2. Add a URL to urlpatterns:  path('', Home.as_view(), name='home')
Including another URLconf
    1. Import the include() function: from django.urls import include, path
    2. Add a URL to urlpatterns:  path('blog/', include('blog.urls'))
"""
from django.contrib import admin
from django.urls import include, path
from employees.token_views import EmployeeTokenObtainPairView, EmployeeTokenRefreshView
from employees.password_views import PasswordChangeAPIView
from .auth_views import PasswordResetConfirmView, PasswordResetRequestView
from .report_views import reports_overview

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/reports/overview/', reports_overview, name='reports-overview'),
    path('api/', include('employees.urls')),
    path('api/attendance/', include('attendance.urls')),
    path('api/leave-requests/', include('leaves.urls')),
    path('api/salary-components/', include('salary_components.urls')),
    path('api/payroll/', include('payroll.urls')),
    path('api/appraisals/', include('appraisals.urls')),
    path('api/auth/change-password/', PasswordChangeAPIView.as_view(), name='password_change'),
    path('api/token/', EmployeeTokenObtainPairView.as_view(), name='token_obtain_pair'),
    path('api/token/refresh/', EmployeeTokenRefreshView.as_view(), name='token_refresh'),
    path('api/password-reset/', PasswordResetRequestView.as_view(), name='password_reset_request'),
    path('api/password-reset/confirm/', PasswordResetConfirmView.as_view(), name='password_reset_confirm'),
]
