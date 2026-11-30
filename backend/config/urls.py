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
from rest_framework_simplejwt.views import TokenRefreshView
from .auth_views import (
    PasswordResetConfirmView,
    PasswordResetRequestView,
    PayWiseTokenObtainPairView,
    LogoutView,
)
from .report_views import reports_export, reports_overview

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/reports/overview/', reports_overview, name='reports-overview'),
    path('api/reports/export.csv', reports_export, name='reports-export'),
    path('api/reports/export.xlsx', reports_export, name='reports-export-xlsx'),
    path('api/', include('employees.urls')),
    path('api/attendance/', include('attendance.urls')),
    path('api/leave-requests/', include('leaves.urls')),
    path('api/salary-components/', include('salary_components.urls')),
    path('api/payroll/', include('payroll.urls')),
    path('api/appraisals/', include('appraisals.urls')),
    path(
        'api/token/',
        PayWiseTokenObtainPairView.as_view(),
        name='token_obtain_pair',
    ),
    path('api/token/refresh/', TokenRefreshView.as_view(), name='token_refresh'),
    path('api/token/logout/', LogoutView.as_view(), name='token_logout'),
    path('api/password-reset/', PasswordResetRequestView.as_view(), name='password_reset_request'),
    path('api/password-reset/confirm/', PasswordResetConfirmView.as_view(), name='password_reset_confirm'),
]
