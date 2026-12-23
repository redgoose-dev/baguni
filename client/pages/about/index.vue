<template>
<article class="about">
  <header class="header">
    <p>파일 데이터를 담아두는</p>
    <h1>
      <img src="../../assets/images/symbol.svg" alt="바구니">
    </h1>
    <em>Version: {{$version}}</em>
  </header>
  <figure class="symbol-image">
    <img
      src="../../assets/images/img-about-banner@2x.webp"
      width="2880"
      height="1040"
      alt="symbol image"
      draggable="false"/>
  </figure>
  <div class="content">
    <div class="content__wrap">
      <p class="description">
        “바구니”는 파일을 담아두고 관리하는 간편한 웹 프로그램입니다.<br/>
        이 오픈소스 프로그램은 어디에서든 사용할 수 있으며 개인 및 조직에서 파일을 효율적으로 관리할 수 있는 솔루션을 제공합니다.<br/>
        <br/>
        바구니는 다음과 같은 기능을 가지고 있습니다.
      </p>
      <div class="feature">
        <section>
          <h1>파일관리</h1>
          <p>
            바구니를 사용하여 파일을 업로드, 다운로드, 삭제하고 필요한 파일을 쉽게 관리할 수 있습니다.
          </p>
        </section>
        <section>
          <h1>컬렉션으로 분류</h1>
          <p>
            파일을 폴더별로 정리하여 보관할 수 있습니다. 사용자는 파일을 빠르게 찾을 수 있습니다.
          </p>
        </section>
        <section>
          <h1>검색 기능</h1>
          <p>
            파일을 빠르게 찾기 위한 검색 기능을 제공합니다. 사용자는 파일 이름 또는 카테고리를 기반으로 파일을 검색할 수 있습니다.
          </p>
        </section>
      </div>
      <hr class="line">
      <article class="links">
        <h2>링크</h2>
        <ul>
          <li>- GitHub: <a href="https://github.com/redgoose-dev/baguni" target="_blank">https://github.com/redgoose-dev/baguni</a></li>
          <li>- Author: <a href="https://redgoose.me" target="_blank">https://redgoose.me</a></li>
        </ul>
      </article>
    </div>
  </div>
</article>
</template>

<script setup>
import { computed } from 'vue'
import pkg from '../../../package.json'

const $version = computed(() => {
  return pkg.version || undefined
})
</script>

<style src="./index.scss" lang="scss" scoped></style>
