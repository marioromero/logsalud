<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\File;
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

    public function test_preview_assets_use_stable_deterministic_content_version(): void
    {
        $this->withSyntheticPublic(function (string $publicPath): void {
            $buildPath = $publicPath.'/build';
            mkdir($buildPath, 0777, true);
            file_put_contents($buildPath.'/app.css', 'body{color:red}');
            file_put_contents($buildPath.'/app.js', 'console.log(1)');

            $preview = $this->get('/preview');
            $preview->assertOk();
            $version = $this->assertVersionedAssetUrls($preview->getContent());

            $again = $this->get('/preview');
            $again->assertOk();
            $this->assertSame($version, $this->assertVersionedAssetUrls($again->getContent()));

            $qa = $this->get('/preview?qa=tools');
            $qa->assertOk();
            $this->assertSame($version, $this->assertVersionedAssetUrls($qa->getContent()));

            $gallery = $this->get('/gallery');
            $gallery->assertOk();
            $this->assertSame($version, $this->assertVersionedAssetUrls($gallery->getContent()));

            file_put_contents($buildPath.'/app.css', 'body{color:blue}');
            $cssChanged = $this->assertVersionedAssetUrls(
                $this->get('/preview')->assertOk()->getContent(),
            );
            $this->assertNotSame($version, $cssChanged);

            file_put_contents($buildPath.'/app.css', 'body{color:red}');
            file_put_contents($buildPath.'/app.js', 'console.log(2)');
            $jsChanged = $this->assertVersionedAssetUrls(
                $this->get('/preview')->assertOk()->getContent(),
            );
            $this->assertNotSame($version, $jsChanged);
            $this->assertNotSame($cssChanged, $jsChanged);

            $this->get('/')->assertRedirect('/gallery');
        });
    }

    public function test_preview_assets_render_safely_when_build_files_are_missing(): void
    {
        $this->withSyntheticPublic(function (string $publicPath): void {
            $preview = $this->get('/preview');
            $preview->assertOk();
            $this->assertUnversionedAssetUrls($preview->getContent());

            $qa = $this->get('/preview?qa=tools');
            $qa->assertOk();
            $this->assertUnversionedAssetUrls($qa->getContent());

            $gallery = $this->get('/gallery');
            $gallery->assertOk();
            $this->assertUnversionedAssetUrls($gallery->getContent());

            mkdir($publicPath.'/build', 0777, true);
            file_put_contents($publicPath.'/build/app.css', 'body{color:red}');
            $partial = $this->get('/preview');
            $partial->assertOk();
            $this->assertUnversionedAssetUrls($partial->getContent());

            file_put_contents($publicPath.'/build/app.js', 'console.log(1)');
            $complete = $this->get('/preview');
            $complete->assertOk();
            $this->assertVersionedAssetUrls($complete->getContent());
        });
    }

    public function test_preview_gallery_and_root_are_unavailable_in_production(): void
    {
        $this->app['env'] = 'production';

        $this->get('/preview')->assertNotFound();
        $this->get('/gallery')->assertNotFound();
        $this->get('/')->assertNotFound();
    }

    private function withSyntheticPublic(callable $callback): void
    {
        $originalPublicPath = $this->app->publicPath();
        $temporaryPublicPath = sys_get_temp_dir().'/logsalud-preview-build-'.bin2hex(random_bytes(8));
        mkdir($temporaryPublicPath, 0777, true);
        $this->app->usePublicPath($temporaryPublicPath);

        try {
            $callback($temporaryPublicPath);
        } finally {
            $this->app->usePublicPath($originalPublicPath);
            File::deleteDirectory($temporaryPublicPath);
        }
    }

    /** @return array{0: string, 1: string} */
    private function assetUrls(string $html): array
    {
        preg_match('/<link[^>]+rel="stylesheet"[^>]+href="([^"]+)"/', $html, $cssMatch);
        preg_match('/<script[^>]+type="module"[^>]+src="([^"]+)"/', $html, $jsMatch);

        return [$cssMatch[1] ?? '', $jsMatch[1] ?? ''];
    }

    private function assertVersionedAssetUrls(string $html): string
    {
        [$cssUrl, $jsUrl] = $this->assetUrls($html);

        $this->assertSame('/build/app.css', parse_url($cssUrl, PHP_URL_PATH));
        $this->assertSame('/build/app.js', parse_url($jsUrl, PHP_URL_PATH));

        parse_str((string) parse_url($cssUrl, PHP_URL_QUERY), $cssQuery);
        parse_str((string) parse_url($jsUrl, PHP_URL_QUERY), $jsQuery);

        $this->assertArrayHasKey('v', $cssQuery);
        $this->assertArrayHasKey('v', $jsQuery);
        $this->assertIsString($cssQuery['v']);
        $this->assertMatchesRegularExpression('/^[a-f0-9]{32,64}$/', $cssQuery['v']);
        $this->assertSame($cssQuery['v'], $jsQuery['v']);

        return $cssQuery['v'];
    }

    private function assertUnversionedAssetUrls(string $html): void
    {
        [$cssUrl, $jsUrl] = $this->assetUrls($html);

        $this->assertSame('/build/app.css', $cssUrl);
        $this->assertSame('/build/app.js', $jsUrl);
    }
}
