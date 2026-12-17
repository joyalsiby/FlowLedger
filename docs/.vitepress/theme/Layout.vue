<script setup lang="ts">
import DefaultTheme from "vitepress/theme";

const { Layout } = DefaultTheme;
</script>

<template>
  <Layout>
    <template #layout-top>
      <div class="fl-scroll-progress" aria-hidden="true" />
    </template>
  </Layout>
</template>
