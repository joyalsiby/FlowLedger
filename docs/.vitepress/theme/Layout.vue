<script setup lang="ts">
import DefaultTheme from "vitepress/theme";
import makerPreview from "../../images/maker-portfolio-preview.jpg";
import makerPortrait from "../../images/maker-portrait.webp";

const { Layout } = DefaultTheme;
</script>

<template>
  <Layout>
    <template #layout-top>
      <div class="fl-scroll-progress" aria-hidden="true" />
    </template>

    <!-- Quiet editorial maker card in the right rail on every interior docs page -->
    <template #aside-outline-after>
      <a
        href="https://joyalsiby.com/?ref=flowledger-docs"
        target="_blank"
        rel="noopener noreferrer"
        class="fl-aside-maker"
        aria-label="Explore more products and design work by Joyal Siby at joyalsiby.com"
      >
        <div class="fl-aside-maker-media">
          <img
            :src="makerPreview"
            alt="Preview of joyalsiby.com portfolio"
            loading="lazy"
          />
        </div>
        <div class="fl-aside-maker-body">
          <div class="fl-aside-maker-author">
            <img
              :src="makerPortrait"
              alt="Joyal Siby"
              class="fl-aside-maker-avatar"
              width="28"
              height="28"
              loading="lazy"
            />
            <div>
              <div class="fl-aside-maker-name">Joyal Siby</div>
              <div class="fl-aside-maker-role">Maker of FlowLedger</div>
            </div>
          </div>
          <p class="fl-aside-maker-hook">
            Like how this feels? See the other products, identities, and tools I design.
          </p>
          <span class="fl-aside-maker-cta">
            Explore joyalsiby.com
            <span aria-hidden="true">↗</span>
          </span>
        </div>
      </a>
    </template>
  </Layout>
</template>
