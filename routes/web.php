<?php

use Illuminate\Support\Facades\Route;
use Inertia\Inertia;

Route::get('/', function () {
    abort_unless(app()->environment(['local', 'testing']), 404);

    return redirect()->route('gallery');
});

Route::get('/gallery', function () {
    abort_unless(app()->environment(['local', 'testing']), 404);

    return Inertia::render('Gallery');
})->name('gallery');

Route::get('/preview', function () {
    abort_unless(app()->environment(['local', 'testing']), 404);

    return Inertia::render('Identity/Preview');
})->name('preview');
