<?php

namespace Tests\Feature;

use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class GalleryTest extends TestCase
{
    public function test_gallery_page_renders_inertia_component(): void
    {
        $response = $this->get('/gallery');

        $response->assertOk();
        $response->assertInertia(fn (Assert $page) => $page->component('Gallery', false));
    }

    public function test_root_redirects_to_gallery(): void
    {
        $this->get('/')->assertRedirect('/gallery');
    }

    public function test_health_endpoint_is_available(): void
    {
        $this->get('/up')->assertOk();
    }

    public function test_gallery_is_unavailable_in_production(): void
    {
        $this->app['env'] = 'production';

        $this->get('/gallery')->assertNotFound();
        $this->get('/')->assertNotFound();
    }
}
