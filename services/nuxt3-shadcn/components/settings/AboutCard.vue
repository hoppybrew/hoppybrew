<template>
  <Card data-testid="settings-about">
    <CardHeader>
      <CardTitle>About HoppyBrew</CardTitle>
      <CardDescription>
        Version {{ appVersion }} · free software under the
        <a
          :href="PROJECT_LINKS.licence"
          target="_blank"
          rel="noopener noreferrer"
          class="underline underline-offset-2"
        >GNU AGPL v3.0</a>
        ·
        <a
          :href="PROJECT_LINKS.source"
          target="_blank"
          rel="noopener noreferrer"
          class="underline underline-offset-2"
          data-testid="settings-about-source"
        >source code</a>
        ·
        <a
          :href="PROJECT_LINKS.website"
          target="_blank"
          rel="noopener noreferrer"
          class="underline underline-offset-2"
          data-testid="settings-about-website"
        >hoppybrew.eu</a>
      </CardDescription>
    </CardHeader>
    <CardContent class="space-y-2 text-sm" data-testid="settings-about-support">
      <!-- What to copy into a bug report. It used to stand in the sidebar. -->
      <p v-if="build" class="text-xs text-muted-foreground break-words" data-testid="settings-about-build">
        {{ build }}
      </p>
      <p class="font-medium">Support the project</p>
      <p class="text-muted-foreground">
        HoppyBrew is free and keeps your brewing data on your own server;
        donations help keep it maintained.
      </p>
      <a
        :href="PROJECT_LINKS.liberapay"
        target="_blank"
        rel="noopener noreferrer"
        class="inline-flex min-h-10 items-center gap-2 underline underline-offset-2"
        data-testid="settings-about-liberapay"
      >
        <Icon name="lucide:heart-handshake" class="h-4 w-4 shrink-0" aria-hidden="true" />
        Support HoppyBrew on Liberapay
      </a>
      <p class="text-xs text-muted-foreground">
        You can give once or regularly (weekly, monthly or yearly).
      </p>
    </CardContent>
  </Card>
</template>

<script setup lang="ts">
/**
 * Settings > About (#357): the version, the licence and the source, and a
 * quiet "Support the project" section with a plain link to Liberapay (one-off
 * or recurring). The sidebar has the same link in one line; there is no
 * pop-up, banner or reminder anywhere. The icons come from
 * the app's own bundle; no script, image or embed from that site is
 * loaded, and nothing leaves the browser until a link is clicked.
 */
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { formatDateTime } from '@/lib/dates'
import { tx } from '@/lib/translate'
import { PROJECT_LINKS } from '@/utils/projectLinks'

const config = useRuntimeConfig()
const appVersion = config.public.appVersion as string
const gitSha = (config.public.gitSha as string) || ''
const buildDate = (config.public.buildDate as string) || ''
const build = [
  gitSha ? `commit ${gitSha.slice(0, 7)}` : '',
  buildDate ? tx('built {0}', [formatDateTime(buildDate)]) : '',
]
  .filter(Boolean)
  .join(' · ')
</script>
