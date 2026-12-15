from django.http import JsonResponse

def home(request):
    return JsonResponse({
        "project": "PEYVAND",
        "message": "API is running",
        "status": "success",
    })