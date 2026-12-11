<?php

namespace Tests\Feature;

use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class FrontendPreviewTest extends TestCase
{
    public function test_preview_page_renders_identity_inertia_component(): void
    {
        $response = $this->get('/preview');

        $response->assertOk();
        $response->assertInertia(fn (Assert $page) => $page->component('Identity/Preview', false));
    }

    public function test_gallery_and_root_behaviour_remain_unchanged(): void
    {
        $gallery = $this->get('/gallery');

        $gallery->assertOk();
        $gallery->assertInertia(fn (Assert $page) => $page->component('Gallery', false));

        $this->get('/')->assertRedirect('/gallery');
    }

    public function test_preview_gallery_and_root_are_unavailable_in_production(): void
    {
        $this->app['env'] = 'production';

        $this->get('/preview')->assertNotFound();
        $this->get('/gallery')->assertNotFound();
        $this->get('/')->assertNotFound();
    }
}
