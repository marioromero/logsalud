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
