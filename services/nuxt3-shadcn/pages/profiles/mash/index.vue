<script setup lang="ts">
import { computed, ref, onMounted } from 'vue'
import { Button } from '@/components/ui/button'
import { useApi } from '@/composables/useApi'
import ListPage from '@/components/list/ListPage.vue'
import ListToolbar from '@/components/list/ListToolbar.vue'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import MiniProfileCurve from '@/components/profiles/MiniProfileCurve.vue'
import ProfileKindList from '@/components/profiles/ProfileKindList.vue'
import { mashList, type MashProfileListed } from '@/composables/profileLists'
import { mashCurve } from '@/lib/profileKinds'
import { plural } from '~/lib/plural'
import { tx } from '@/lib/translate'

const mashProfiles = ref<MashProfileListed[]>([])
const loading = ref(false)
// `error` is a list that could not be loaded (shown instead of the list);
// `actionError` a delete that failed (shown above the list, which stays).
const error = ref('')
const actionError = ref('')
const api = useApi()
const searchQuery = ref('')
// Asks before a profile is deleted, in the app (#709); was the browser's
// confirm().
const confirmDialog = ref<InstanceType<typeof ConfirmDialog> | null>(null)

const filteredProfiles = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  if (!q) return mashProfiles.value
  return mashProfiles.value.filter(
    (p) => p.name?.toLowerCase().includes(q) || p.notes?.toLowerCase().includes(q)
  )
})

async function fetchMashProfiles() {
  loading.value = true
  error.value = ''

  try {
    const response = await api.get<MashProfileListed[]>('/api/mash')

    if (response.error.value) {
      throw new Error(response.error.value)
    }

    mashProfiles.value = response.data.value || []
  } catch (err: any) {
    error.value = err.message || tx('Failed to fetch mash profiles')
    console.error('Error fetching mash profiles:', err)
  } finally {
    loading.value = false
  }
}

async function deleteMashProfile(id: string | number, name: string) {
  const ok = await confirmDialog.value?.ask({
    title: tx('Delete this mash profile?'),
    description: tx('"{0}" is deleted. This cannot be undone.', [name]),
  })
  if (!ok) return
  actionError.value = ''

  try {
    const response = await api.delete(`/api/mash/${id}`)

    if (response.error.value) {
      throw new Error(response.error.value)
    }

    // Remove from list
    mashProfiles.value = mashProfiles.value.filter(
      (profile) => profile.id !== id
    )
  } catch (err: any) {
    actionError.value = err.message || tx('Failed to delete mash profile')
    console.error('Error deleting mash profile:', err)
  }
}

const list = computed(() => mashList(filteredProfiles.value))

onMounted(fetchMashProfiles)
</script>

<template>
  <ListPage
    title="Mash Profiles"
    icon="lucide:thermometer"
    description="How warm the malt stands and for how long, sorted by what it does to the beer"
    :count="`${filteredProfiles.length} of ${plural(mashProfiles.length, 'profile')}`"
    :loading="loading"
    loading-label="Loading mash profiles…"
    :error="error"
    :empty="mashProfiles.length === 0"
    :no-matches="filteredProfiles.length === 0"
    empty-icon="lucide:thermometer"
    empty-title="No Mash Profiles Yet"
    empty-description="Create your first mash profile to get started"
    no-matches-title="No mash profiles match"
    @clear-filters="searchQuery = ''"
  >
    <template #actions>
      <Button as-child>
        <NuxtLink href="/profiles/mash/newMash">
          <Icon name="lucide:plus" class="mr-2 h-4 w-4" />
          Create New Profile
        </NuxtLink>
      </Button>
    </template>

    <!-- A failed delete: the list stays, the reason shows above it -->
    <template #notices>
      <div
        v-if="actionError"
        role="alert"
        class="bg-destructive/10 text-destructive border border-destructive rounded-lg p-4"
      >
        {{ actionError }}
      </div>
    </template>

    <template #toolbar>
      <ListToolbar v-model:search="searchQuery" placeholder="Search mash profiles..." />
    </template>

    <template #empty-action>
      <Button as-child>
        <NuxtLink href="/profiles/mash/newMash">
          Create Your First Profile
        </NuxtLink>
      </Button>
    </template>

    <ProfileKindList
      :groups="list.groups" :link="(profile) => `/profiles/mash/${profile.id}`"
      @delete="(profile) => deleteMashProfile(profile.id, profile.name)">
      <template #picture="{ profile, kind }">
        <MiniProfileCurve :steps="mashCurve(profile.steps)" :span="list.spans[kind]" :low="list.low" :high="list.high" />
      </template>
    </ProfileKindList>

    <ConfirmDialog ref="confirmDialog" />
  </ListPage>
</template>
