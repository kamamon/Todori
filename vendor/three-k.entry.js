// 3Dマップで使う three.js の部品（esbuild でまとめて vendor/three-k.min.js をつくる）
//   cd vendor の外で: npx esbuild vendor/three-k.entry.js --bundle --minify --format=iife --legal-comments=none --target=es2019 --outfile=three-k.tmp.js
//   （three@0.170.0。できたファイルの先頭に three.js の MIT ライセンスの文を付ける）
import {
  WebGLRenderer, Scene, PerspectiveCamera, Color, Fog, HemisphereLight, DirectionalLight, AmbientLight,
  Mesh, InstancedMesh, Group, Object3D, BoxGeometry, CylinderGeometry, ConeGeometry, PlaneGeometry, SphereGeometry,
  CircleGeometry, ExtrudeGeometry, Shape, BufferGeometry, BufferAttribute, Float32BufferAttribute,
  MeshLambertMaterial, MeshStandardMaterial, MeshBasicMaterial, LineBasicMaterial, LineSegments, EdgesGeometry,
  Vector2, Vector3, Matrix4, Quaternion, Euler, Raycaster, Box3, MathUtils, PCFSoftShadowMap, SRGBColorSpace,
  CanvasTexture, Sprite, SpriteMaterial, DoubleSide, RepeatWrapping, Clock,
  TorusGeometry, LatheGeometry, IcosahedronGeometry, Points, PointsMaterial, LinearFilter, LinearMipmapLinearFilter,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
window.THREE_K = {
  WebGLRenderer, Scene, PerspectiveCamera, Color, Fog, HemisphereLight, DirectionalLight, AmbientLight,
  Mesh, InstancedMesh, Group, Object3D, BoxGeometry, CylinderGeometry, ConeGeometry, PlaneGeometry, SphereGeometry,
  CircleGeometry, ExtrudeGeometry, Shape, BufferGeometry, BufferAttribute, Float32BufferAttribute,
  MeshLambertMaterial, MeshStandardMaterial, MeshBasicMaterial, LineBasicMaterial, LineSegments, EdgesGeometry,
  Vector2, Vector3, Matrix4, Quaternion, Euler, Raycaster, Box3, MathUtils, PCFSoftShadowMap, SRGBColorSpace,
  CanvasTexture, Sprite, SpriteMaterial, DoubleSide, RepeatWrapping, Clock,
  TorusGeometry, LatheGeometry, IcosahedronGeometry, Points, PointsMaterial, LinearFilter, LinearMipmapLinearFilter,
  OrbitControls, mergeGeometries, RoundedBoxGeometry,
};
