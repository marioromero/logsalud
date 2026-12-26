@php
    $buildCssPath = public_path('build/app.css');
    $buildJsPath = public_path('build/app.js');
    $buildVersion = '';
    if (is_file($buildCssPath) && is_readable($buildCssPath) && is_file($buildJsPath) && is_readable($buildJsPath)) {
        $buildCssHash = hash_file('sha256', $buildCssPath);
        $buildJsHash = hash_file('sha256', $buildJsPath);
        if ($buildCssHash !== false && $buildJsHash !== false) {
            $buildVersion = hash('sha256', $buildCssHash.'|'.$buildJsHash);
        }
    }
    $buildQuery = $buildVersion !== '' ? '?v='.$buildVersion : '';
@endphp
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title inertia>{{ config('app.name', 'LogSalud') }}</title>
    <link rel="stylesheet" href="/build/app.css{{ $buildQuery }}">
    <script type="module" src="/build/app.js{{ $buildQuery }}" defer></script>
    @inertiaHead
</head>
<body class="bg-canvas text-ink antialiased">
    @inertia
</body>
</html>
