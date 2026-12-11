<?php

use Illuminate\Support\Facades\Route;
use Inertia\Inertia;

Route::get('/', fn () => redirect()->route('gallery'));

Route::get('/gallery', fn () => Inertia::render('Gallery'))->name('gallery');
