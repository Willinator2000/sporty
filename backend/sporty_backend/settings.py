import os

DEBUG = os.environ.get("SPORTY_DJANGO_DEBUG") == "1"
SECRET_KEY = os.environ.get("SPORTY_DJANGO_SECRET_KEY", "")
ALLOWED_HOSTS = os.environ.get("SPORTY_DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1,[::1]").split(",")
ROOT_URLCONF = "sporty_backend.urls"
INSTALLED_APPS = ["sporty_backend"]
MIDDLEWARE = ["django.middleware.security.SecurityMiddleware", "django.middleware.common.CommonMiddleware"]
