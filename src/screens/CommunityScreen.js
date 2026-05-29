import React from 'react';
import { View, Text, StyleSheet, ScrollView, Image, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

export default function CommunityScreen() {
  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      
      {/* HEADER */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color="#000" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Community</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        
        {/* TOP GROWERS SECTION */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Top Growers</Text>
          <Text style={styles.sectionSubtitle}>This Week</Text>
        </View>

        <View style={styles.leaderboardCard}>
          
          {/* Rank 2 */}
          <View style={styles.podiumSide}>
            <View style={styles.avatarContainer}>
              <Image source={{ uri: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150' }} style={styles.avatarSide} />
              <View style={styles.rankBadgeSilver}><Text style={styles.rankText}>2</Text></View>
            </View>
            <Text style={styles.podiumName}>Sameera</Text>
            <Text style={styles.podiumXp}>4.2k XP</Text>
          </View>

          {/* Rank 1 (Center) */}
          <View style={styles.podiumCenter}>
            <Ionicons name="ribbon" size={24} color="#84CC16" style={styles.crownIcon} />
            <View style={[styles.avatarContainer, styles.avatarCenterBorder]}>
              <Image source={{ uri: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=150' }} style={styles.avatarCenter} />
              <View style={styles.rankBadgeGold}><Text style={styles.rankText}>1</Text></View>
            </View>
            <Text style={[styles.podiumName, { fontSize: 16, marginTop: 8 }]}>Thari</Text>
            <Text style={[styles.podiumXp, { color: '#84CC16', fontWeight: '800' }]}>5.8k XP</Text>
          </View>

          {/* Rank 3 */}
          <View style={styles.podiumSide}>
            <View style={styles.avatarContainer}>
              <Image source={{ uri: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150' }} style={styles.avatarSide} />
              <View style={styles.rankBadgeBronze}><Text style={styles.rankText}>3</Text></View>
            </View>
            <Text style={styles.podiumName}>Charith</Text>
            <Text style={styles.podiumXp}>3.9k XP</Text>
          </View>
        </View>

        {/* RANKING PILL */}
        <View style={styles.rankingPill}>
          <View style={styles.rankCircle}><Text style={styles.rankCircleText}>42</Text></View>
          <Text style={styles.rankingTextPrimary}>Your Ranking</Text>
          <Text style={styles.rankingTextSecondary}>Next: Master Gardener</Text>
          <View style={styles.tinyGreenDot} />
        </View>

        {/* UNLOCKED BADGES */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Unlocked Badges</Text>
          <Text style={styles.sectionSubtitle}>View All</Text>
        </View>

        <View style={styles.badgesRow}>
          <View style={styles.badgeItem}>
            <View style={[styles.badgeIconBox, styles.badgeActiveBox]}>
              <Ionicons name="leaf" size={24} color="#1C1C1E" />
            </View>
            <Text style={styles.badgeLabelActive}>First Bloom</Text>
          </View>
          
          <View style={styles.badgeItem}>
            <View style={[styles.badgeIconBox, styles.badgeActiveBox]}>
              <Ionicons name="water" size={24} color="#1C1C1E" />
            </View>
            <Text style={styles.badgeLabelActive}>Hydrator</Text>
          </View>
          
          <View style={styles.badgeItem}>
            <View style={[styles.badgeIconBox, styles.badgeInactiveBox]}>
              <Ionicons name="leaf-outline" size={24} color="#D1D1D6" />
            </View>
            <Text style={styles.badgeLabelInactive}>Eco King</Text>
          </View>
          
          <View style={styles.badgeItem}>
            <View style={[styles.badgeIconBox, styles.badgeInactiveBox]}>
              <Ionicons name="people-outline" size={24} color="#D1D1D6" />
            </View>
            <Text style={styles.badgeLabelInactive}>Helper</Text>
          </View>
        </View>

        {/* WEEKLY HARVESTS */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Weekly Harvests</Text>
        </View>

        {/* POST 1 */}
        <View style={styles.postCard}>
          <Image source={{ uri: 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?w=800' }} style={styles.postImage} />
          <View style={styles.postContent}>
            <View style={styles.postHeader}>
              <Image source={{ uri: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150' }} style={styles.postAvatar} />
              <View style={styles.postHeaderText}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Text style={styles.postAuthor}>Nadeeshaaaa</Text>
                  <View style={styles.eliteBadge}><Text style={styles.eliteText}>ELITE</Text></View>
                </View>
                <Text style={styles.postMeta}>HARVESTED CHERRY TOMATOES • 2H AGO</Text>
              </View>
            </View>
            <Text style={styles.postCaption}>
              Finally hit the full harvest cycle! These are the sweetest tomatoes I've grown yet. 🍅
            </Text>
            <View style={styles.postActions}>
              <View style={styles.actionLeft}>
                <TouchableOpacity style={styles.actionIcon}><Ionicons name="heart" size={20} color="#1C1C1E" /><Text style={styles.actionText}>128</Text></TouchableOpacity>
                <TouchableOpacity style={styles.actionIcon}><Ionicons name="chatbubble-outline" size={20} color="#1C1C1E" /><Text style={styles.actionText}>24</Text></TouchableOpacity>
              </View>
              <TouchableOpacity><Ionicons name="share-social-outline" size={22} color="#1C1C1E" /></TouchableOpacity>
            </View>
          </View>
        </View>

        {/* POST 2 */}
        <View style={styles.postCard}>
          <Image source={{ uri: 'https://images.unsplash.com/photo-1615485925600-97237c4fc1ec?w=800' }} style={styles.postImage} />
          <View style={styles.postContent}>
            <View style={styles.postHeader}>
              <Image source={{ uri: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=150' }} style={styles.postAvatar} />
              <View style={styles.postHeaderText}>
                <Text style={styles.postAuthor}>Imashaa</Text>
                <Text style={styles.postMeta}>HARVESTED SWEET BASIL • 5H AGO</Text>
              </View>
            </View>
            <Text style={styles.postCaption}>
              Pesto tonight! The AquaGrow nutrients really made a difference in the leaf size this week. 🌿
            </Text>
            <View style={styles.postActions}>
              <View style={styles.actionLeft}>
                <TouchableOpacity style={styles.actionIcon}><Ionicons name="heart-outline" size={20} color="#8E8E93" /><Text style={[styles.actionText, {color: '#8E8E93'}]}>84</Text></TouchableOpacity>
                <TouchableOpacity style={styles.actionIcon}><Ionicons name="chatbubble-outline" size={20} color="#8E8E93" /><Text style={[styles.actionText, {color: '#8E8E93'}]}>12</Text></TouchableOpacity>
              </View>
              <TouchableOpacity><Ionicons name="share-social-outline" size={22} color="#8E8E93" /></TouchableOpacity>
            </View>
          </View>
        </View>

      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FAFAFA' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 15 },
  backButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#F2F2F7', justifyContent: 'center', alignItems: 'center' },
  headerTitle: { fontSize: 22, fontWeight: '800', color: '#1C1C1E' },
  scrollContent: { padding: 20, paddingBottom: 40 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 10, marginBottom: 15 },
  sectionTitle: { fontSize: 20, fontWeight: '800', color: '#1C1C1E' },
  sectionSubtitle: { fontSize: 12, color: '#8E8E93', fontWeight: '600', marginBottom: 2 },
  leaderboardCard: { backgroundColor: '#1C1C1E', borderRadius: 24, paddingVertical: 30, paddingHorizontal: 20, flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-end', marginBottom: 20 },
  podiumSide: { alignItems: 'center', marginHorizontal: 15 },
  podiumCenter: { alignItems: 'center', marginHorizontal: 15, marginBottom: 15, position: 'relative' },
  avatarContainer: { position: 'relative', marginBottom: 8 },
  avatarSide: { width: 56, height: 56, borderRadius: 28, borderWidth: 2, borderColor: '#333' },
  avatarCenter: { width: 72, height: 72, borderRadius: 36 },
  avatarCenterBorder: { borderWidth: 3, borderColor: '#84CC16', borderRadius: 40, padding: 2 },
  crownIcon: { position: 'absolute', top: -25, zIndex: 10 },
  rankBadgeGold: { position: 'absolute', bottom: -5, alignSelf: 'center', backgroundColor: '#F59E0B', width: 20, height: 20, borderRadius: 10, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: '#1C1C1E' },
  rankBadgeSilver: { position: 'absolute', bottom: -5, alignSelf: 'center', backgroundColor: '#9CA3AF', width: 20, height: 20, borderRadius: 10, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: '#1C1C1E' },
  rankBadgeBronze: { position: 'absolute', bottom: -5, alignSelf: 'center', backgroundColor: '#B45309', width: 20, height: 20, borderRadius: 10, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: '#1C1C1E' },
  rankText: { fontSize: 10, fontWeight: 'bold', color: '#FFF' },
  podiumName: { color: '#FFF', fontSize: 13, fontWeight: '700' },
  podiumXp: { color: '#8E8E93', fontSize: 10, fontWeight: '600', marginTop: 2 },
  rankingPill: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F2F2F7', borderRadius: 30, padding: 8, paddingRight: 20, marginBottom: 30, alignSelf: 'center' },
  rankCircle: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#1C1C1E', justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  rankCircleText: { color: '#FFF', fontSize: 12, fontWeight: 'bold' },
  rankingTextPrimary: { fontSize: 13, fontWeight: '700', color: '#1C1C1E', marginRight: 6 },
  rankingTextSecondary: { fontSize: 13, color: '#8E8E93', marginRight: 8 },
  tinyGreenDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#84CC16' },
  badgesRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 30 },
  badgeItem: { alignItems: 'center', width: '22%' },
  badgeIconBox: { width: 60, height: 60, borderRadius: 20, justifyContent: 'center', alignItems: 'center', marginBottom: 8, borderWidth: 1 },
  badgeActiveBox: { backgroundColor: '#FFF', borderColor: '#E5E5EA' },
  badgeInactiveBox: { backgroundColor: '#FAFAFA', borderColor: '#F2F2F7', borderStyle: 'dashed' },
  badgeLabelActive: { fontSize: 10, fontWeight: '800', color: '#1C1C1E' },
  badgeLabelInactive: { fontSize: 10, fontWeight: '600', color: '#D1D1D6' },
  postCard: { backgroundColor: '#FFF', borderRadius: 24, marginBottom: 25, borderWidth: 1, borderColor: '#F2F2F7', overflow: 'hidden' },
  postImage: { width: '100%', height: 200, backgroundColor: '#F2F2F7' },
  postContent: { padding: 15 },
  postHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  postAvatar: { width: 40, height: 40, borderRadius: 20, marginRight: 12 },
  postHeaderText: { flex: 1 },
  postAuthor: { fontSize: 14, fontWeight: '800', color: '#1C1C1E', marginRight: 8 },
  eliteBadge: { backgroundColor: '#84CC16', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  eliteText: { fontSize: 8, fontWeight: '900', color: '#1C1C1E' },
  postMeta: { fontSize: 9, color: '#8E8E93', fontWeight: '700', marginTop: 2, letterSpacing: 0.5 },
  postCaption: { fontSize: 14, color: '#3A3A3C', lineHeight: 20, marginBottom: 15 },
  postActions: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 15, borderTopWidth: 1, borderTopColor: '#F2F2F7' },
  actionLeft: { flexDirection: 'row' },
  actionIcon: { flexDirection: 'row', alignItems: 'center', marginRight: 20 },
  actionText: { fontSize: 14, fontWeight: '700', color: '#1C1C1E', marginLeft: 6 },
});