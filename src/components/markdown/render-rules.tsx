import {
  View,
  Text,
  Linking,
  Image,
  ScrollView,
  type ImageProps,
  type ImageStyle,
  type ViewStyle,
  type TextStyle,
} from 'react-native';
import type { RenderRules, StyleMap } from './types';
import { CodeBlock } from './code-block';

// Helper to safely get styles with proper casting
const getViewStyle = (styles: StyleMap, key: string): ViewStyle | undefined =>
  styles[key] as ViewStyle | undefined;
const getTextStyle = (styles: StyleMap, key: string): TextStyle | undefined =>
  styles[key] as TextStyle | undefined;

const renderRules: RenderRules = {
  root: ({ node, styles, children }) => (
    <View key={node.key} style={getViewStyle(styles, '_VIEW_SAFE_root')}>
      {children}
    </View>
  ),
  paragraph: ({ node, styles, children, parentStack }) => {
    const inListItem = parentStack.some((p) => p.type === 'listItem');
    return (
      <Text
        key={node.key}
        style={[
          getTextStyle(styles, 'paragraph'),
          inListItem && { marginVertical: 0 },
        ]}
      >
        {children}
      </Text>
    );
  },
  strong: ({ node, styles, children }) => (
    <Text key={node.key} style={getTextStyle(styles, 'strong')}>
      {children}
    </Text>
  ),
  emphasis: ({ node, styles, children }) => (
    <Text key={node.key} style={getTextStyle(styles, 'emphasis')}>
      {children}
    </Text>
  ),
  delete: ({ node, styles, children }) => (
    <Text key={node.key} style={getTextStyle(styles, 'delete')}>
      {children}
    </Text>
  ),
  text: ({ node, styles }) => (
    <Text key={node.key} style={getTextStyle(styles, 'text')} maxFontSizeMultiplier={1.2}>
      {node.value}
    </Text>
  ),
  blockquote: ({ node, styles, children }) => (
    <View key={node.key} style={getViewStyle(styles, '_VIEW_SAFE_blockquote')}>
      {children}
    </View>
  ),
  break: ({ node, styles }) => (
    <Text key={node.key} style={getTextStyle(styles, 'text')}>
      {'\n'}
    </Text>
  ),
  thematicBreak: ({ node, styles }) => (
    <View key={node.key} style={getViewStyle(styles, `_VIEW_SAFE_${node.type}`)} />
  ),
  code: ({ node }) => (
    <CodeBlock key={node.key} code={node.value} language={node.lang || undefined} />
  ),
  inlineCode: ({ node, styles }) => (
    <Text key={node.key} style={getTextStyle(styles, node.type)}>
      {node.value}
    </Text>
  ),
  image: ({ node, styles }) => {
    const imageProps: ImageProps = {
      source: { uri: node.url },
      style: styles.image as ImageStyle,
      ...(node.alt
        ? {
            accessibilityLabel: node.alt,
            alt: node.alt,
            accessible: true,
          }
        : null),
    };
    return <Image key={node.key} {...imageProps} />;
  },
  link: ({ node, styles, children, extras }) => {
    const onPress = () => {
      if (extras?.onPress) extras.onPress(node.url);
      else void Linking.openURL(node.url);
    };
    return (
      <Text key={node.key} onPress={onPress} style={getTextStyle(styles, 'link')}>
        {children}
      </Text>
    );
  },
  list: ({ node, styles, children }) => (
    <View key={node.key} style={getViewStyle(styles, `_VIEW_SAFE_${node.type}`)}>
      {children}
    </View>
  ),
  listItem: ({ node, styles, children, extras }) => (
    <View key={node.key} style={getViewStyle(styles, 'listItem')}>
      {typeof extras?.checked === 'boolean' ? (
        <Text style={getTextStyle(styles, 'listBullet')}>
          {extras.checked ? '☑' : '☐'}
        </Text>
      ) : extras?.customListStyleType ? (
        extras.customListStyleType
      ) : (
        <Text style={getTextStyle(styles, 'listBullet')}>{extras?.listStyleType}</Text>
      )}
      <View style={getViewStyle(styles, 'listItemContent')}>{children}</View>
    </View>
  ),
  table: ({ node, styles, children }) => (
    <ScrollView
      key={node.key}
      horizontal
      nestedScrollEnabled
      showsHorizontalScrollIndicator
      contentContainerStyle={{ minWidth: '100%' }}
    >
      <View style={getViewStyle(styles, '_VIEW_SAFE_table')}>{children}</View>
    </ScrollView>
  ),
  tableRow: ({ node, styles, children, extras }) => (
    <View
      key={node.key}
      style={[
        getViewStyle(styles, '_VIEW_SAFE_tableRow'),
        extras?.isHeader && getViewStyle(styles, '_VIEW_SAFE_tableHeaderRow'),
      ]}
    >
      {children}
    </View>
  ),
  tableCell: ({ node, styles, children, extras }) => (
    <View
      key={node.key}
      style={[
        getViewStyle(styles, '_VIEW_SAFE_tableCell'),
        extras?.isHeader && getViewStyle(styles, '_VIEW_SAFE_tableHeaderCell'),
      ]}
    >
      <Text
        style={[
          getTextStyle(styles, 'tableCellText'),
          extras?.isHeader && getTextStyle(styles, 'tableHeaderCellText'),
          { textAlign: extras?.align?.[extras.cellIndex] ?? 'left' },
        ]}
      >
        {children}
      </Text>
    </View>
  ),
  heading: ({ node, styles, children }) => (
    <Text key={node.key} style={getTextStyle(styles, `heading${node.depth}`)}>
      {children}
    </Text>
  ),
  unknown: ({ node }) => {
    console.warn('Unknown node type encountered', node.type);
    return null;
  },
};

export default renderRules;
