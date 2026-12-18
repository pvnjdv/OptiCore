from django.urls import path

from . import views

urlpatterns = [
    path('', views.dashboard),
    path('process/', views.drain),
    path('workflows/<str:kind>/', views.settings),
    path('workflows/<str:kind>/preview/', views.preview_workflow),
    path('workflows/<str:kind>/run/', views.run_now),
    path('runs/<int:pk>/retry/', views.retry),
    path('approvals/', views.propose),
    path('approvals/<int:pk>/decision/', views.decision),
]
