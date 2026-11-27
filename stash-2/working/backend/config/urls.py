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
from django.views.decorators.csrf import csrf_exempt
@csrf_exempt
def employee_token_obtain_pair(request):
    # Import lazily to avoid importing SimpleJWT views while DRF is resolving
    # the project's custom authentication classes.
    from employees.token_views import EmployeeTokenObtainPairView

    return EmployeeTokenObtainPairView.as_view()(request)


@csrf_exempt
def token_refresh(request):
    from rest_framework_simplejwt.views import TokenRefreshView

    return TokenRefreshView.as_view()(request)

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/', include('employees.urls')),
    path('api/attendance/', include('attendance.urls')),
    path('api/leave-requests/', include('leaves.urls')),
    path('api/salary-components/', include('salary_components.urls')),
    path('api/payroll/', include('payroll.urls')),
    path('api/token/', employee_token_obtain_pair, name='token_obtain_pair'),
    path('api/token/refresh/', token_refresh, name='token_refresh'),
]
