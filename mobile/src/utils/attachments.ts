import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { Alert, Platform } from 'react-native';
import type { MessageAttachment } from '../types/chat';

const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;

export async function pickImageFromGallery(): Promise<MessageAttachment | null> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    Alert.alert(
      'Нет доступа к галерее',
      'Разреши доступ к фото в настройках устройства, чтобы прикрепить снимок задачи.',
    );
    return null;
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 0.85,
  });

  if (result.canceled || !result.assets?.[0]) {
    return null;
  }

  const asset = result.assets[0];
  return {
    uri: asset.uri,
    type: 'image',
    name: asset.fileName ?? 'photo.jpg',
    mimeType: asset.mimeType ?? 'image/jpeg',
    size: asset.fileSize,
  };
}

export async function takePhotoWithCamera(): Promise<MessageAttachment | null> {
  const permission = await ImagePicker.requestCameraPermissionsAsync();
  if (!permission.granted) {
    Alert.alert(
      'Нет доступа к камере',
      'Разреши доступ к камере, чтобы сфотографировать условие задачи.',
    );
    return null;
  }

  const result = await ImagePicker.launchCameraAsync({
    quality: 0.85,
  });

  if (result.canceled || !result.assets?.[0]) {
    return null;
  }

  const asset = result.assets[0];
  return {
    uri: asset.uri,
    type: 'image',
    name: asset.fileName ?? 'camera_task.jpg',
    mimeType: asset.mimeType ?? 'image/jpeg',
    size: asset.fileSize,
  };
}

export async function pickDocumentFile(): Promise<MessageAttachment | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      ...(Platform.OS === 'web' ? ['.pdf', '.docx'] : []),
    ],
    copyToCacheDirectory: true,
    multiple: false,
  });

  if (result.canceled || !result.assets?.[0]) {
    return null;
  }

  const asset = result.assets[0];
  if (!/\.(pdf|docx)$/i.test(asset.name)) throw new Error('Выбери файл PDF или DOCX.');
  if ((asset.size ?? 0) > MAX_DOCUMENT_BYTES) throw new Error('Файл превышает 10 МБ.');
  return {
    uri: asset.uri,
    type: 'file',
    name: asset.name,
    mimeType: asset.mimeType ?? 'application/octet-stream',
    size: asset.size,
  };
}

export async function readDocument(attachment: MessageAttachment): Promise<ArrayBuffer> {
  if (Platform.OS !== 'web') {
    const file = new File(attachment.uri);
    if (file.size > MAX_DOCUMENT_BYTES) throw new Error('Файл превышает 10 МБ.');
    return file.arrayBuffer();
  }
  const response = await fetch(attachment.uri);
  if (!response.ok) throw new Error('Выбери файл заново, чтобы загрузить его в чат.');
  const bytes = await response.arrayBuffer();
  if (bytes.byteLength > MAX_DOCUMENT_BYTES) throw new Error('Файл превышает 10 МБ.');
  return bytes;
}
